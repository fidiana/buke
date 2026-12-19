"""Builds the web server. "npm run dev" in the app folder starts it together with the app."""

from fastapi import FastAPI

from app.api import errors, status


def create_app() -> FastAPI:
    app = FastAPI(title="Bukë")
    errors.install(app)
    app.include_router(status.router, prefix="/api")
    return app


app = create_app()
