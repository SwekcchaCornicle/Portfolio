# Portfolio

Run these PowerShell commands from the project root containing Backend and Document. Use Python 3.11 or newer.

    python -m venv .venv
    .\.venv\Scripts\python.exe -m pip install -r Backend\requirements.txt
    .\.venv\Scripts\python.exe -m uvicorn Backend.main:app --host 127.0.0.1 --port 8000

Visit http://127.0.0.1:8000/ and http://127.0.0.1:8000/docs for the site and interactive API. Serve through FastAPI only. A static server can expose old files and cannot load the API.

The server discovers */portfolio/index.html beside Backend. To override paths, set $env:PORTFOLIO_FRONTEND or $env:PORTFOLIO_DOCUMENT before starting. Relative values resolve from the project root. Use --port to change the port.

## Editing content

FastAPI builds one in-memory snapshot at startup. A visible page checks /api/version every four seconds, then replaces its data from /api/snapshot. The same public records drive /api/knowledge and chat. No database or API keys are needed.

Run from the project root with the environment activated.

    $env:PORTFOLIO_WATCH = "1"
    python -m uvicorn Backend.main:app --host 127.0.0.1 --port 8000

The optional development watcher scans every second. Requests also check local changes without the watcher. Each process reuses unchanged files by mtime, size and file identity, and compares SHA-256 digests. To force rehashing and notify running servers to refresh public sources, run

    python -m Backend.sync

The command touches Backend/.refresh. Servers check this signal during their next scan. Public services refresh in the background every 15 minutes while active. Set PORTFOLIO_OFFLINE=1 before startup for local-only operation.

### Publication rules

- Personal_Info/personal_info.json selects public identity, chat, career, services and contact fields. The selected career.resume.file supplies missing structured entries and additional technical skills even when the PDF is not published. Set career.resume.publish to true only for a reviewed public PDF; when published, it is embedded on the Experience page and available to download. Supported timeline lines use organization followed by MM/YYYY – MM/YYYY or Present and a role or degree on the next line. Named skill groups follow Technical Skills. JSON wins for matching entries. Review extracted fields before deploying.
- The portrait requires its own publish flag. Family requires personal.family.publish and approved_photo_files. Unselected files in these folders have no public route.
- Technical_Project accepts JSON with id, name and repo (HTTPS GitHub repository), plus optional description, detail, stack, highlights, image and publish. sources.github.owner and featured_repositories select ordered repositories. Public READMEs supply sanitized, formatted case studies and actual README images; relative images resolve against the repository default branch. Main thumbnails prioritize application screenshots, then architecture diagrams, and preserve descriptive alt text. A local image takes priority. Projects without suitable README images use a text-only preview. Exclude using exclude_repositories or publish false.
- contact.credly_certifications_url selects public Credly badges. contact.substack_url and sources.substack.featured_articles select the public feed, archive and featured posts. Use Substack /home/post/p-ID links for direct lookup. Only posts marked for everyone are fetched; full public HTML and images are preserved, while RSS previews remain excerpts. External availability and publication permissions affect coverage.
- Article, Painting, Content, Certificates and Creations are public input folders, including subfolders. Keep private material and secrets outside them. Approved extensions are JPEG, JPG, PNG, WebP, BMP, GIF (first frame), PDF, DOCX, TXT, MD, Markdown and JSON. Files above 25 MB, symlinks, hardlinks and names starting with a dot, underscore or tilde are skipped. PDF extraction reads up to 80 text pages without OCR. Local document text is limited to 150,000 characters per card. Images are re-encoded without embedded metadata.
- An image such as Painting/Sky.jpg works alone. Add Painting/Sky.json with optional title, description, type, date, issuer or url. Alternatively name the file explicitly relative to the collection root.

      {"file":"Sky.jpg","title":"Sky","publish":true}

  To suppress an item, set publish to false. Keep sidecars paired when renaming files. Omitting or deleting a sidecar restores automatic publication. Secret detection is a secondary safeguard and cannot identify all sensitive content. Review every file before placing it in a public folder.

## Tests

From the project root run python -m unittest Backend.test_api. With the server running, run node Frontend/portfolio/tests/logic_test.cjs (Node 18+) and optionally python Frontend/portfolio/tests/smoke_test.py with Python Playwright and Chromium installed. Set PORTFOLIO_URL for a different server or CHROMIUM_PATH for an installed browser.

The lightweight page-transition, reveal, pointer-lighting and reading-progress behavior lives in `motion.js` and `motion.css`. They are loaded before the portfolio renderer and are served through the FastAPI frontend allowlist. Route refreshes caused by background synchronization do not replay page entrances, and nonessential effects respect reduced-motion preferences.

