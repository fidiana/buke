"""Every error leaves this server as {"error": "message"}, because the app shows that text to the person."""

import logging
import traceback

from fastapi import FastAPI, Request, Response
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException

log = logging.getLogger("buke")


class UserError(Exception):
    """An error whose message is safe and useful to show in the app."""


def reply(status: int, message: str) -> JSONResponse:
    return JSONResponse({"error": message}, status_code=status)


async def on_user_error(request: Request, error: UserError) -> JSONResponse:
    return reply(422, str(error))


async def on_http_error(request: Request, error: HTTPException) -> JSONResponse:
    """Such as an address that does not exist."""
    return reply(error.status_code, error.detail)


async def on_bad_input(request: Request, error: RequestValidationError) -> JSONResponse:
    """The request did not match what the route asks for."""
    return reply(400, "That request was not understood.")


async def catch_the_rest(request: Request, call_next) -> Response:
    """Anything nobody planned for: a bug, or a service that failed in a new way."""
    try:
        return await call_next(request)
    except Exception as error:
        # Log the kind of error and the lines of code, never its message: that can contain what someone said.
        lines = "".join(traceback.format_tb(error.__traceback__))
        log.error("%s in %s %s\n%s", type(error).__name__, request.method, request.url.path, lines)
        return reply(500, "Something went wrong. Please try again.")


def install(app: FastAPI) -> None:
    app.add_exception_handler(UserError, on_user_error)
    app.add_exception_handler(HTTPException, on_http_error)
    app.add_exception_handler(RequestValidationError, on_bad_input)
    app.middleware("http")(catch_the_rest)
