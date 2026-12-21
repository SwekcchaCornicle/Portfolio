import hashlib
import json
import os
import re
import stat
import threading
import time
from functools import lru_cache
from pathlib import Path
from types import SimpleNamespace

from fastapi.encoders import jsonable_encoder

from . import sources
from .extract import SECRET
from .services import COLLECTIONS, IMAGES, TEXT, Documents, configured
from .models import Profile

lock = threading.RLock()
cache = {}
current = remote = pending = None
signal = Path(__file__).with_name(".refresh")
refresh_time = 0


def read_file(path, force):
    info = path.stat()
    stamp = (info.st_mtime_ns, info.st_ctime_ns, info.st_size, info.st_ino)
    if not force and path in cache and cache[path][0] == stamp:
        return cache[path]
    data = path.read_bytes()
    return stamp, hashlib.sha256(data).hexdigest(), data


@lru_cache(2)
def publication(data):
    return Profile.model_validate_json(data)


def scan(root, force):
    files = {}
    profile_path = root / "Personal_Info" / "personal_info.json"
    if (not approved(profile_path.parent) or not approved(profile_path)
            or profile_path.stat().st_nlink != 1 or profile_path.stat().st_size > 1000000):
        raise ValueError("Invalid profile")
    files[profile_path] = read_file(profile_path, force)
    profile = publication(files[profile_path][2])
    family = profile.personal.family
    selected = {
        "Resume": [profile.career.resume.file],
        "Family": family.approved_photo_files if family.publish else [],
        "Personal_Info": ["personal_info.json"] + ([profile.identity.photo.file] if profile.identity.photo.publish else []),
    }
    for folder, names in selected.items():
        selected[folder] = {Documents.key(folder, name) for name in names}
    for folder in (*COLLECTIONS.values(), "Personal_Info", "Family", "Resume", "Technical_Project"):
        base = root / folder
        if not base.is_dir() or base.resolve() != base:
            continue
        for directory, dirs, names in os.walk(base, onerror=raise_error):
            parent = Path(directory)
            dirs[:] = [d for d in dirs if approved(parent / d)]
            for name in names:
                path = parent / name
                ext = path.suffix.lower()
                if ext not in TEXT | IMAGES | {".json"} or not approved(path):
                    continue
                key = path.relative_to(root).as_posix()
                if folder in selected and key not in selected[folder]:
                    continue
                info = path.stat()
                if not stat.S_ISREG(info.st_mode) or info.st_nlink != 1 or info.st_size > 25000000:
                    continue
                if path != profile_path:
                    files[path] = read_file(path, force)
    cache.clear()
    cache.update(files)
    return {p.relative_to(root).as_posix(): v for p, v in files.items()}


def raise_error(error):
    raise error


def approved(path):
    return (not re.search(r"(?i)^[.~_]|(?:^|[ ._-])(?:private|secret|secrets|credentials|passwords?|draft|internal|confidential|env)(?:[ ._-]|$)", path.name)
            and not path.is_symlink() and path.resolve() == path)


def knowledge(data):
    records = []
    for section, rows in data.items():
        if section in ("personal-info", "contact", "family"):
            continue
        if section == "skills":
            rows = [dict(title=k, body=", ".join(v)) for k,v in rows.items()]
        for row in rows if isinstance(rows, list) else [rows]:
            title = next((row[k] for k in ("title", "name", "company", "institution") if row.get(k)), section)
            content = " ".join(str(row.get(k) or "") for k in (
                "description", "issuer", "date", "role", "degree", "summary", "detail", "body")).strip()
            records.append(dict(section=section, title=title, text=content))
    return records


def merge(data, extra):
    for p in data["projects"]:
        fields = extra["projects"].get(p["repo"], {})
        for key, value in fields.items():
            if value and (not p[key] or key == "detail"):
                p[key] = value
    data["certificates"].extend(extra["certificates"])
    articles = {a["url"]: a for a in data["articles"] if a["url"]}
    for url, item in extra["articles"].items():
        if url in articles:
            articles[url].update(item)
        elif item["url"] not in articles:
            data["articles"].append(item)
    # Prefer the canonical post when the same essay was also exported to PDF.
    def normalize(title):
        return re.sub(r"\W+", " ", title.casefold()).strip()
    titles = {normalize(a["title"]) for a in extra["articles"].values()}
    data["articles"] = [a for a in data["articles"] if a["url"] or not any(
        normalize(a["title"]) in (title, normalize(data["personal-info"]["identity"]["full_name"]) + " " + title)
        for title in titles)]


def update_remote(config, token):
    global remote, pending
    try:
        value = sources.fetch(config)
        with lock:
            remote = (config, token, value)
    finally:
        with lock:
            pending = None


def snapshot(force=False, online=False):
    global current, pending
    with lock:
        root = configured("PORTFOLIO_DOCUMENT", "Document")
        token = signal.stat().st_mtime_ns if signal.exists() else 0
        files = scan(root, force or not current or current.token != token)
        fingerprint = (root, sorted((k,v[1]) for k,v in files.items()), token, id(remote))
        if not force and current and current.fingerprint == fingerprint:
            if online:
                schedule(current.config, token)
            return current
        doc = Documents({k:v[2] for k,v in files.items()})
        p = doc.profile
        data = dict(contact=p.contact, experience=p.career.experience, education=p.career.education,
                    skills=p.career.skill_groups, resume=doc.resume(), family=doc.family())
        data["personal-info"] = doc.personal()
        for section in (*COLLECTIONS, "projects"):
            try:
                data[section] = doc.projects() if section == "projects" else doc.collection(section)
            except (ValueError, OSError):
                doc.errors.append(section)
                data[section] = []
                folder = COLLECTIONS.get(section, "Technical_Project")
                doc.files = {k:v for k,v in doc.files.items() if not k.startswith(folder+"/")}
        data = jsonable_encoder(data)
        config = (tuple(x["repo"] for x in data["projects"]), str(p.contact.credly_certifications_url),
                  str(p.contact.substack_url), tuple(map(str, p.sources.substack.featured_articles)))
        if remote and remote[0] == config:
            extra, errors = remote[2]
            merge(data, extra)
            doc.errors.extend(errors)
        payload = dict(sections=data, errors=sorted(set(doc.errors)), knowledge=knowledge(data))
        encoded = json.dumps(payload, ensure_ascii=False, sort_keys=True)
        if SECRET.search(encoded):
            raise ValueError("Sensitive content")
        if online:
            schedule(config, token)
        digest = hashlib.sha256(encoded.encode())
        for key in sorted(doc.files):
            digest.update(files[key][1].encode())
        payload["version"] = digest.hexdigest()
        current = SimpleNamespace(fingerprint=fingerprint, payload=payload, media=doc.files,
                                  config=config, token=token)
        return current


def schedule(config, token):
    global pending, refresh_time
    if pending or os.getenv("PORTFOLIO_OFFLINE") == "1":
        return
    if remote and remote[:2] == (config, token) and time.monotonic() < refresh_time:
        return
    refresh_time = time.monotonic() + 900
    pending = threading.Thread(target=update_remote, args=(config, token), daemon=True)
    pending.start()


if __name__ == "__main__":
    signal.touch()
    view = snapshot(force=True)
    print("Local version", view.payload["version"], "errors", view.payload["errors"])
    print("Signalled running servers to refresh local and public sources.")
