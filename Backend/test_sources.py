import base64
import unittest
from unittest.mock import patch

from .sources import article, github


class PublicSourceTests(unittest.TestCase):
    def test_github_readme_renders_markdown_and_selects_real_images(self):
        readme = """# Demo

A useful application with a detailed introduction that explains what this project does.

[![Build](https://img.shields.io/badge/build-passing-green)](https://example.test)

![Dashboard screenshot](assets/dashboard.png)

<img src="assets/architecture.png" alt="Architecture diagram">

![Reference architecture][architecture]

[architecture]: assets/reference-architecture.png

| Component | Purpose |
| --- | --- |
| API | Serves data |

```python
print("assets/not-an-image.png")
```

<script>alert("unsafe")</script>
"""
        response = {
            "content": base64.b64encode(readme.encode()).decode(),
            "download_url": "https://raw.githubusercontent.com/acme/demo/refs/heads/main/README.md",
            "sha": "deadbeef",
        }
        with patch("Backend.sources.get", return_value=response):
            project = github("https://github.com/acme/demo")

        self.assertEqual(
            project["image"],
            "https://raw.githubusercontent.com/acme/demo/refs/heads/main/assets/dashboard.png",
        )
        self.assertEqual(
            [item["src"] for item in project["readme_images"]],
            [
                "https://raw.githubusercontent.com/acme/demo/refs/heads/main/assets/dashboard.png",
                "https://raw.githubusercontent.com/acme/demo/refs/heads/main/assets/architecture.png",
                "https://raw.githubusercontent.com/acme/demo/refs/heads/main/assets/reference-architecture.png",
            ],
        )
        self.assertIn("<table>", project["detail_html"])
        self.assertIn("<pre><code>", project["detail_html"])
        self.assertIn('print("assets/not-an-image.png")', project["detail_html"])
        self.assertNotIn("img.shields.io", project["detail_html"])
        self.assertNotIn("<script", project["detail_html"])
        self.assertNotIn("opengraph.githubassets.com", project["image"])

    def test_github_readme_without_images_has_no_unrelated_thumbnail(self):
        response = {
            "content": base64.b64encode(b"# Text only\n\nA complete description without any README images.").decode(),
            "download_url": "https://raw.githubusercontent.com/acme/demo/refs/heads/main/README.md",
            "sha": "deadbeef",
        }
        with patch("Backend.sources.get", return_value=response):
            project = github("https://github.com/acme/demo")

        self.assertEqual(project["image"], "")
        self.assertEqual(project["readme_images"], [])

    def test_github_readme_keeps_percent_sized_architecture_and_moodify_images(self):
        def response(readme, repository):
            return {
                "content": base64.b64encode(readme.encode()).decode(),
                "download_url": f"https://raw.githubusercontent.com/acme/{repository}/refs/heads/main/README.md",
                "sha": "deadbeef",
            }

        brazilian = """## Architecture
<p><img src="docs/images/validation-evidence.svg" alt="Validation evidence"
width="100%"/></p>
<p align="center"><img src="docs/images/architecture-overview.svg"
alt="AWS data quality platform architecture" width="100%"/></p>
<p><img src="docs/images/athena-results-preview.svg" alt="Athena query result preview"
width="100%"/></p>
"""
        moodify = """# Moodify

![Moodify playlist builder showing mood, genre, and listener preference controls](docs/images/moodify-playlist-builder.png)
![Architecture diagram](docs/images/architecture.svg)
"""
        with patch(
            "Backend.sources.get",
            side_effect=[
                response(brazilian, "brazilian"),
                response(moodify, "moodify"),
            ],
        ):
            architecture_project = github("https://github.com/acme/brazilian")
            moodify_project = github("https://github.com/acme/moodify")

        self.assertEqual(
            architecture_project["image"],
            "https://raw.githubusercontent.com/acme/brazilian/refs/heads/main/docs/images/architecture-overview.svg",
        )
        self.assertEqual(architecture_project["imageAlt"], "AWS data quality platform architecture")
        self.assertEqual(
            moodify_project["image"],
            "https://raw.githubusercontent.com/acme/moodify/refs/heads/main/docs/images/moodify-playlist-builder.png",
        )
        self.assertEqual(
            moodify_project["imageAlt"],
            "Moodify playlist builder showing mood, genre, and listener preference controls",
        )

    def test_substack_article_preserves_public_html_and_sanitizes_unsafe_markup(self):
        post = {
            "audience": "everyone",
            "title": "A public essay",
            "canonical_url": "https://writer.substack.com/p/public-essay",
            "post_date": "2026-12-04T10:00:00Z",
            "body_html": (
                "<h2>Opening</h2><p>First paragraph.</p>"
                "<figure><img src='images/portrait.jpg' alt='Portrait'>"
                "<figcaption>A caption.</figcaption></figure>"
                "<blockquote><p>A quotation.</p></blockquote>"
                "<script>unsafe()</script>"
            ),
        }
        result = article(post, complete=True)

        self.assertFalse(result["excerpt"])
        self.assertEqual(result["slug"], "public-essay")
        self.assertIn("<h2>Opening</h2>", result["content_html"])
        self.assertIn("<figure>", result["content_html"])
        self.assertIn("<figcaption>A caption.</figcaption>", result["content_html"])
        self.assertIn("https://writer.substack.com/p/images/portrait.jpg", result["content_html"])
        self.assertNotIn("<script", result["content_html"])
        self.assertGreaterEqual(result["reading_time"], 1)

    def test_substack_paid_posts_are_not_returned(self):
        self.assertIsNone(article({
            "audience": "only_paid",
            "title": "Private",
            "canonical_url": "https://writer.substack.com/p/private",
            "body_html": "<p>Not public</p>",
        }, complete=True))


if __name__ == "__main__":
    unittest.main()
