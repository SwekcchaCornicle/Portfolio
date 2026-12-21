import json
from PIL import Image
from docx import Document
import os
import tempfile
import time
import unittest
from pathlib import Path
from unittest.mock import patch

from fastapi.testclient import TestClient
from .main import app
from .services import configured


class PortfolioTests(unittest.TestCase):
    def setUp(self):
        offline = patch.dict(os.environ, PORTFOLIO_OFFLINE="1")
        offline.start()
        self.addCleanup(offline.stop)
        self.client = TestClient(app)
        self.source = configured("PORTFOLIO_DOCUMENT", "Document") / "Personal_Info/personal_info.json"

    def test_routes(self):
        sections = ("personal-info experience education skills projects articles paintings "
                    "certificates creations content-creation resume family contact")
        for section in sections.split():
            with self.subTest(section=section):
                response = self.client.get("/api/" + section)
                self.assertEqual(response.status_code, 200, response.text[:180])
        self.assertEqual(self.client.get("/").status_code, 200)
        for path in ("/Document/Personal_Info/personal_info.json", "/assets/private.pdf",
                     "/api/media/Personal_Info/personal_info.json", "/Backend/main.py"):
            self.assertEqual(self.client.get(path).status_code, 404)

    def test_motion_assets_are_served_from_the_frontend_allowlist(self):
        for name, content_type in (("motion.js", "javascript"), ("motion.css", "text/css")):
            with self.subTest(asset=name):
                response = self.client.get("/" + name)
                self.assertEqual(response.status_code, 200)
                self.assertIn(content_type, response.headers["content-type"])
                self.assertTrue(response.content)
        self.assertEqual(self.client.get("/secrets.txt").status_code, 404)

    def test_startup_and_watcher(self):
        from . import sync
        with tempfile.TemporaryDirectory() as tmp, patch.dict(
                os.environ, PORTFOLIO_DOCUMENT=tmp, PORTFOLIO_WATCH="1"):
            root = Path(tmp)
            (root / "Personal_Info").mkdir()
            (root / "Personal_Info/personal_info.json").write_bytes(self.source.read_bytes())
            (root / "Content").mkdir()
            with TestClient(app):
                version = sync.current.payload["version"]
                (root / "Content/Watcher.md").write_text("New watcher entry")
                deadline = time.monotonic() + 6
                while sync.current.payload["version"] == version and time.monotonic() < deadline:
                    time.sleep(0.1)
                self.assertIn("New watcher entry", str(sync.current.payload["knowledge"]))
                self.assertIn("New watcher entry", str(sync.current.payload["sections"]["content-creation"]))

    def test_publication_and_reload(self):
        with tempfile.TemporaryDirectory() as tmp, patch.dict(os.environ, PORTFOLIO_DOCUMENT=tmp):
            root = Path(tmp)
            config = root / "Personal_Info/personal_info.json"
            config.parent.mkdir()
            self.assertEqual(self.client.get("/api/personal-info").status_code, 503)
            config.write_text("{invalid")
            self.assertEqual(self.client.get("/api/personal-info").status_code, 503)
            data = json.loads(self.source.read_text(encoding="utf-8-sig"))
            data["personal"]["family"] = dict(publish=False, public_story="private")
            cv = data["career"]["resume"] = dict(file="Resume/test.pdf", publish=False)
            (root / "Resume").mkdir()
            (root / cv["file"]).write_bytes(b"%PDF-test")
            config.write_text(json.dumps(data))
            self.assertFalse(self.client.get("/api/family").json()["text"])
            self.assertFalse(self.client.get("/api/resume").json()["url"])
            self.assertEqual(self.client.get("/api/media/Resume/test.pdf").status_code, 404)
            cv["publish"] = True
            config.write_text(json.dumps(data))
            url = self.client.get("/api/resume").json()["url"]
            self.assertEqual(self.client.get(url).content, b"%PDF-test")
            (root / "Painting").mkdir()
            Image.new("RGB", (10, 10)).save(root / "Painting/art.jpg")
            image = self.client.get("/api/paintings").json()[0]["image"]
            self.assertEqual(self.client.get(image).headers["content-type"], "image/webp")
            (root / "Painting/art.json").write_text(json.dumps(
                dict(title="Art", file="art.jpg", publish=False)))
            self.assertEqual(self.client.get(image).status_code, 404)

    def test_site_and_chat_lifecycle(self):
        with tempfile.TemporaryDirectory() as tmp, patch.dict(os.environ, PORTFOLIO_DOCUMENT=tmp):
            root = Path(tmp)
            (root / "Personal_Info").mkdir()
            (root / "Personal_Info/personal_info.json").write_bytes(self.source.read_bytes())
            folder = root / "Creations"
            folder.mkdir()
            path = folder / "sunrise.md"

            def check(present, absent):
                site = self.client.get("/api/creations").text
                chat = self.client.get("/api/knowledge").text
                for value in (site, chat):
                    for word in present:
                        self.assertIn(word, value)
                    for word in absent:
                        self.assertNotIn(word, value)
                return self.client.get("/api/version").json()["version"]

            initial = check([], ["sunrise"])
            path.write_text("amber sky")
            added = check(["sunrise", "amber sky"], [])
            self.assertNotEqual(initial, added)
            path.touch()
            self.assertEqual(added, check(["sunrise"], []))
            path.write_text("green sky")
            changed = check(["green sky"], ["amber sky"])
            self.assertNotEqual(added, changed)
            path = path.rename(folder / "sunset.txt")
            self.assertNotEqual(changed, check(["sunset", "green sky"], ["sunrise"]))
            path.unlink()
            self.assertEqual(initial, check([], ["sunset", "green sky"]))
            doc = Document()
            doc.add_paragraph("violet mist")
            doc.save(folder / "poem.docx")
            (folder / "private.txt").write_text("hidden prose")
            (folder / "note.md").write_text("api_key=hiddenvalue")
            check(["violet mist"], ["hidden prose", "hiddenvalue"])
            self.assertEqual(self.client.get("/api/media/Creations/poem.docx").status_code, 404)
            self.assertEqual(self.client.get("/api/media/Creations/%2e%2e%2fPersonal_Info/personal_info.json").status_code, 404)

    def test_gallery_metadata(self):
        with tempfile.TemporaryDirectory() as tmp, patch.dict(os.environ, PORTFOLIO_DOCUMENT=tmp):
            root = Path(tmp)
            (root / "Personal_Info").mkdir()
            (root / "Personal_Info/personal_info.json").write_bytes(self.source.read_bytes())
            (root / "Painting").mkdir()
            photo = root / "Painting/Sky.png"
            Image.new("RGB", (4, 4)).save(photo)
            sidecar = photo.with_suffix(".json")
            sidecar.write_text('{"title":"Dawn"}')
            payload = self.client.get("/api/snapshot").json()
            self.assertIn("Dawn", str(payload["knowledge"]))
            url = payload["sections"]["paintings"][0]["image"]
            sidecar.write_text('{"publish":false}')
            self.assertEqual(self.client.get(url).status_code, 404)
            self.assertNotIn("Dawn", self.client.get("/api/knowledge").text)
            self.assertEqual(self.client.get("/api/paintings").json(), [])

    def test_private_resume_only_contributes_career_fields(self):
        with tempfile.TemporaryDirectory() as tmp, patch.dict(os.environ, PORTFOLIO_DOCUMENT=tmp):
            root = Path(tmp)
            (root / "Personal_Info").mkdir()
            (root / "Resume").mkdir()
            data = json.loads(self.source.read_text(encoding="utf-8-sig"))
            data["career"].update(experience=[], education=[], skill_groups={},
                                  resume=dict(file="cv.txt", publish=False))
            (root / "Personal_Info/personal_info.json").write_text(json.dumps(data))
            (root / "Resume/cv.txt").write_text(
                "private address line\nExperience\nExample Ltd 01/2023 - Present\nEngineer\n"
                "Education\nExample University 01/2019 - 12/2022\nBSc\nTechnical Skills\nLanguages: Rust")
            response = self.client.get("/api/snapshot")
            self.assertEqual(response.status_code, 200)
            self.assertNotIn("private address line", response.text)
            for word in ("Example Ltd", "Example University", "Rust"):
                self.assertIn(word, str(response.json()["knowledge"]))
            self.assertEqual(self.client.get("/api/media/Resume/cv.txt").status_code, 404)

