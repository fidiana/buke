"""Builds the web server. "npm run dev" in the app folder starts it together with the app."""

import logging

from fastapi import FastAPI
from fastapi.staticfiles import StaticFiles

from app.api import errors, foods, listen, parse, status, transcribe
from app.config import get_settings


def show_logs() -> None:
    """
    Prints Bukë's own log lines, such as what a sentence cost. Without this Python only prints warnings and errors.
    On AWS these lines end up in CloudWatch, its log viewer.
    """
    log = logging.getLogger("buke")
    if not log.handlers:
        handler = logging.StreamHandler()
        handler.setFormatter(logging.Formatter("%(levelname)s:     %(message)s"))
        log.addHandler(handler)
        log.setLevel(logging.INFO)


def create_app() -> FastAPI:
    show_logs()
    app_dir = get_settings().app_dir
    # The list of routes (/docs) is for development, so the container does not show it.
    app = FastAPI(title="Bukë", openapi_url="/openapi.json" if app_dir is None else None)
    errors.install(app)
    app.include_router(status.router, prefix="/api")
    app.include_router(parse.router, prefix="/api")
    app.include_router(transcribe.router, prefix="/api")
    app.include_router(listen.router, prefix="/api")
    app.include_router(foods.router, prefix="/api")

    # In the container, the same server also hands out the app's pages, so the phone needs only one address.
    # It comes last: routes are matched in order, so /api/... is never mistaken for a file.
    if app_dir is not None:
        app.mount("/", StaticFiles(directory=app_dir, html=True), name="app")
    return app


app = create_app()
