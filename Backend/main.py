import asyncio
import os
from contextlib import asynccontextmanager, suppress
from fastapi import FastAPI, HTTPException, Response
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from .services import frontend
from .sync import snapshot


def load(online=True):
    try:
        return snapshot(online=online)
    except (OSError, ValueError):
        raise HTTPException(503, "Portfolio data unavailable") from None


@asynccontextmanager
async def lifespan(app):
    async def watch():
        while True:
            await asyncio.sleep(1)
            with suppress(HTTPException):
                await asyncio.to_thread(load)

    with suppress(HTTPException):
        await asyncio.to_thread(load)
    task = asyncio.create_task(watch()) if os.getenv("PORTFOLIO_WATCH") == "1" else None
    try:
        yield
    finally:
        if task:
            task.cancel()
            with suppress(asyncio.CancelledError):
                await task


app = FastAPI(title="Portfolio", lifespan=lifespan)
site = frontend()


@app.get("/api/media/{key:path}")
def media(key: str):
    data = load(False).media.get(key)
    if data is None:
        raise HTTPException(404)
    mime = "application/pdf" if key.lower().endswith(".pdf") else "image/webp"
    return Response(data, media_type=mime, headers={"Cache-Control":"no-store",
                    "X-Content-Type-Options":"nosniff", "Content-Security-Policy":"sandbox"})


@app.get("/api/{section}")
def section_data(section: str):
    payload = load(section in ("version", "snapshot")).payload
    if section == "snapshot":
        value = payload
    elif section == "version":
        value = {"version": payload["version"]}
    elif section == "knowledge":
        value = payload["knowledge"]
    elif section in payload["sections"]:
        value = payload["sections"][section]
    else:
        raise HTTPException(404)
    return JSONResponse(value, headers={"Cache-Control":"no-store"})


app.mount("/assets/fonts", StaticFiles(directory=site / "assets/fonts"), name="fonts")


@app.get("/", include_in_schema=False)
def index():
    return FileResponse(site / "index.html")


@app.get("/assets/favicon.ico", include_in_schema=False)
def favicon():
    return FileResponse(site / "assets/favicon.ico")


@app.get("/{filename}", include_in_schema=False)
def frontend_file(filename: str):
    if filename not in {"app.js", "styles.css", "profile.js", "motion.js", "motion.css", "index.html"}:
        raise HTTPException(404)
    return FileResponse(site / filename)

