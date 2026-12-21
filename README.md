# Portfolio

A dynamic portfolio website with a FastAPI backend and responsive frontend.

## Run locally

The private `Document` directory is intentionally excluded from this repository. Supply your own approved portfolio data in that directory, or set `PORTFOLIO_DOCUMENT` to its location.

From the project root in PowerShell:

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r Backend\requirements.txt
.\.venv\Scripts\python.exe -m uvicorn Backend.main:app --reload --host 127.0.0.1 --port 8001
```

Open <http://127.0.0.1:8001/>. Keep personal contact details, photographs, and résumé documents in the local `Document` directory; it is ignored by Git.

## Tests

```powershell
.\.venv\Scripts\python.exe -m unittest Backend.test_sources Backend.test_api
$env:PORTFOLIO_URL = "http://127.0.0.1:8001"
node Frontend\portfolio\tests\logic_test.cjs
```
