import os
import hashlib
from .extract import extract, picture, supplement, SECRET
from pathlib import Path
from urllib.parse import quote

from .models import Item, Profile, Project

ROOT = Path(__file__).resolve().parents[1]
IMAGES = {".jpg", ".jpeg", ".png", ".webp", ".gif", ".bmp"}
COLLECTIONS = {
    "articles": "Article", "paintings": "Painting", "certificates": "Certificates",
    "content-creation": "Content", "creations": "Creations",
}


def configured(key, default):
    return (ROOT / os.getenv(key, default)).resolve()


def frontend():
    if os.getenv("PORTFOLIO_FRONTEND"):
        return configured("PORTFOLIO_FRONTEND", "")
    matches = [p.parent for p in ROOT.glob("*/portfolio/index.html")
               if p.with_name("app.js").is_file()]
    if len(matches) != 1:
        raise RuntimeError("Set PORTFOLIO_FRONTEND to the directory containing index.html")
    return matches[0]


TEXT = {".pdf", ".docx", ".txt", ".md", ".markdown"}


class Documents:
    def __init__(self, inputs):
        self.inputs = inputs
        self.files = {}
        self.errors = []
        self.profile = Profile.model_validate_json(inputs.get("Personal_Info/personal_info.json", b""))
        career = self.profile.career
        key = self.key("Resume", career.resume.file)
        if key in inputs and Path(key).suffix.lower() in TEXT:
            try:
                supplement(career, extract(Path(key).suffix.lower(), inputs[key]))
            except ValueError:
                self.errors.append("resume")

    @staticmethod
    def key(folder, name):
        if not name:
            return ""
        path = Path(name)
        if path.anchor or ".." in path.parts or ":" in name or not path.parts:
            raise ValueError("Invalid path")
        return (path if path.parts[0] == folder else Path(folder) / path).as_posix()

    def media(self, folder, name, extensions=IMAGES):
        key = self.key(folder, name)
        if key not in self.inputs:
            return ""
        ext = Path(key).suffix.lower()
        if ext not in extensions:
            return ""
        data = self.inputs[key]
        if ext in IMAGES:
            data = picture(data)
        elif not data.startswith(b"%PDF-") or SECRET.search(data.decode("latin1")):
            return ""
        self.files[key] = data
        return "/api/media/" + quote(key) + "?v=" + hashlib.sha256(data).hexdigest()[:16]

    def paths(self, folder):
        return [Path(k) for k in sorted(self.inputs) if k.startswith(folder + "/")]

    def personal(self):
        p = self.profile
        photo = p.identity.photo
        return dict(identity=p.identity.model_dump(exclude={"photo"}),
                    photo=self.media("Personal_Info", photo.file) if photo.publish else "",
                    photo_alt=photo.alt if photo.publish else "",
                    availability=p.career.availability, preferred_roles=p.career.preferred_roles,
                    immediate_joiner=p.career.immediate_joiner,
                    personal=p.personal.model_dump(exclude={"family"}),
                    services=p.services, chat=p.chat)

    def resume(self):
        cv = self.profile.career.resume
        return dict(summary=self.profile.career.professional_summary,
                    url=self.media("Resume", cv.file, {".pdf"}) if cv.publish else "")

    def family(self):
        family = self.profile.personal.family
        if not family.publish:
            return dict(text="", photos=[])
        photos = [self.media("Family", f) for f in family.approved_photo_files]
        return dict(text=family.public_story, photos=list(filter(None, photos)))

    def projects(self):
        folder = "Technical_Project"
        github = self.profile.sources.github
        excluded = {x.lower() for x in github.exclude_repositories} if github else set()
        projects = {}
        ids = set()
        for path in self.paths(folder):
            if path.suffix.lower() != ".json":
                continue
            project = Project.model_validate_json(self.inputs[path.as_posix()])
            key = project.repo.path.strip("/").lower()
            if not project.publish:
                excluded.add(key.split("/")[-1])
                continue
            if key in projects or project.id in ids:
                raise ValueError("Duplicate project")
            ids.add(project.id)
            projects[key] = project
        result = []
        if github:
            for repo in dict.fromkeys(github.featured_repositories):
                key = f"{github.owner}/{repo}".lower()
                if repo.lower() in excluded:
                    continue
                project = projects.pop(key, None)
                if not project:
                    if repo in ids:
                        raise ValueError("Duplicate project ID")
                    project = Project(id=repo, name=repo.replace("-", " "),
                                      repo=f"https://github.com/{github.owner}/{repo}")
                    ids.add(repo)
                result.append(project)
        result.extend(p for k, p in projects.items() if k.split("/")[-1] not in excluded)
        for project in result:
            project.image = self.media(folder, project.image)
        return result

    def collection(self, section):
        folder = COLLECTIONS[section]
        paths = self.paths(folder)
        claimed, entries = set(), []
        for path in paths:
            if path.suffix.lower() != ".json":
                continue
            item = Item.model_validate_json(self.inputs[path.as_posix()])
            matches = [p for p in paths if p.with_suffix("") == path.with_suffix("") and p != path]
            if not item.file and matches:
                if not item.publish:
                    claimed.update(matches)
                    continue
                item.file = matches[0].as_posix()
            key = self.key(folder, item.file)
            if key:
                if Path(key) in claimed:
                    raise ValueError("Duplicate metadata")
                claimed.add(Path(key))
                if key not in self.inputs:
                    continue
            if item.publish:
                entries.append((item, key, path.stem))
        for path in paths:
            if path not in claimed and path.suffix.lower() in IMAGES | TEXT:
                entries.append((Item(title=path.stem), path.as_posix(), path.stem))
        result, seen = [], set()
        for item, key, stem in entries:
            if key and self.inputs[key] in seen:
                continue
            if key:
                seen.add(self.inputs[key])
            ext = Path(key).suffix.lower()
            body = image = ""
            if ext in TEXT:
                try:
                    body = extract(ext, self.inputs[key])
                except ValueError:
                    self.errors.append(section)
                    continue
                if SECRET.search(body):
                    continue
            elif ext in IMAGES:
                try:
                    image = self.media(folder, key)
                except (ValueError, OSError):
                    self.errors.append(section)
                    continue
            url = str(item.url or image)
            result.append(dict(title=item.title or stem, type=item.type, description=item.description,
                               image=image, url=url, issuer=item.issuer, date=item.date, credential=url,
                               body=body[:150000]))
        if section == "articles":
            for url in self.profile.sources.substack.featured_articles:
                if not any(x["url"] == str(url) for x in result):
                    result.append(dict(title=str(url).split("/")[-1], type="Substack", url=str(url)))
        return result

