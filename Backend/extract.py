import re
import unicodedata
from functools import lru_cache
from io import BytesIO
from zipfile import ZipFile

from docx import Document
from PIL import Image
from pypdf import PdfReader

from .models import Experience, Education

SECRET = re.compile(
    r"(?i)-----BEGIN [\w ]*PRIVATE KEY|(?:AKIA|ASIA)[A-Z0-9]{16}|gh[pousr]_\w{20,}|"
    r"github_pat_|sk-[\w-]{16,}|bearer\s+[\w.-]{10,}|https?://[^/\s]+@|"
    r"""(?:password|passwd|secret|token|api[_ -]?key|access_key|signature)["']?\s*[:=]\s*\S+"""
)


@lru_cache(32)
def picture(data):
    with Image.open(BytesIO(data), formats=["JPEG", "PNG", "WEBP", "GIF", "BMP"]) as im:
        if im.width * im.height > 30000000:
            raise ValueError("Image too large")
        out = BytesIO()
        clean = im.convert("RGBA" if im.mode in ("RGBA", "P", "LA") else "RGB")
        clean.info.clear()
        clean.save(out, "WEBP", quality=90)
        return out.getvalue()


@lru_cache(48)
def extract(ext, data):
    try:
        if ext == ".pdf":
            text = "\n".join(p.extract_text() for p in PdfReader(BytesIO(data)).pages[:80])
        elif ext == ".docx":
            with ZipFile(BytesIO(data)) as z:
                if sum(i.file_size for i in z.infolist()) > 32000000:
                    raise ValueError()
            doc = Document(BytesIO(data))
            text = "\n".join([p.text for p in doc.paragraphs] +
                             [cell.text for t in doc.tables for row in t.rows for cell in row.cells])
        else:
            text = data.decode("utf-8-sig")
        return unicodedata.normalize("NFKC", text).strip()
    except Exception:
        raise ValueError("Unreadable document") from None


def supplement(career, text):
    # Only recognize structured entries. Never copy contact blocks or narrative.
    lines = [s.strip().strip("# ") for s in text.splitlines() if s.strip()]
    for i in range(len(lines)-1, 0, -1):
        if ":" not in lines[i] and ":" in lines[i-1] and lines[i-1].endswith((",", "Amazon")):
            lines[i-1] += " " + lines.pop(i)
    section = ""
    skills = []
    seen = {s.casefold() for group in career.skill_groups.values() for s in group}
    for i, line in enumerate(lines):
        heading = line.lower().rstrip(":")
        if heading in ("experience", "work experience", "professional experience", "education",
                       "technical skills", "skills", "projects", "certification & awards", "summary"):
            section = heading
            continue
        if section.endswith("skills"):
            if ":" in line:
                label, line = line.split(":", 1)
                if not re.search(r"aws|language|cloud|database|devops|tools|framework|architecture|ai|backend|frontend|programming|technolog|platform", label, re.I):
                    section = ""
                    continue
            elif not lines[i-1].endswith(","):
                section = ""
                continue
            for part in line.split(","):
                skill = part.strip()
                if re.fullmatch(r"[A-Za-z][\w /+#().&-]{0,48}", skill) and skill.casefold() not in seen:
                    skills.append(skill)
                    seen.add(skill.casefold())
            continue
        match = re.fullmatch(r"(.+?)\s+(\d\d)/(\d{4})\s*[-–—]\s*(?:(\d\d)/(\d{4})|Present)", line, re.I)
        if not match or i+1 == len(lines):
            continue
        name, month, year, em, ey = match.groups()
        title = re.split(r"\s+\(CGPA| {2,}|\s+[A-Z]\w+, [A-Z]\w+$", lines[i+1])[0]
        if "@" in title+name or SECRET.search(title+name):
            continue
        dates = dict(start_date=f"{year}-{month}", end_date=f"{ey}-{em}" if ey else None)
        if section.endswith("experience") and not any(e.company == name and e.start_date == dates["start_date"] for e in career.experience):
            career.experience.append(Experience(company=name, role=title, **dates))
        if section == "education" and not any(e.institution == name and e.start_date == dates["start_date"] for e in career.education):
            career.education.append(Education(institution=name, degree=title, **dates))
    if skills:
        career.skill_groups.setdefault("resume", []).extend(skills)

