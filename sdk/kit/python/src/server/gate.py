"""The password for the whole site, and the headers of every answer."""

import binascii
from base64 import b64decode
from collections.abc import Awaitable, Callable
from hashlib import sha256
from hmac import compare_digest

from starlette.requests import Request
from starlette.responses import Response

from .config import Config

# The Studio shows the site in a frame on the same origin.
SECURITY_HEADERS = {
    "x-content-type-options": "nosniff",
    "referrer-policy": "strict-origin-when-cross-origin",
    "x-frame-options": "SAMEORIGIN",
    "permissions-policy": "camera=(), geolocation=()",
}


def allowed(config: Config, path: str, authorization: str) -> bool:
    """With SITE_PASSWORD="user:password" the whole site asks for it."""
    # Sanity signs its request to the webhook itself.
    if not config.password or path == "/api/revalidate":
        return True
    scheme, _, value = authorization.partition(" ")
    try:
        given = b64decode(value) if scheme.lower() == "basic" else b""
    except binascii.Error:
        given = b""
    return compare_digest(sha256(given).digest(), sha256(config.password.encode()).digest())


async def guard(config: Config, request: Request, call_next: Callable[[Request], Awaitable[Response]]) -> Response:
    if allowed(config, request.url.path, request.headers.get("authorization", "")):
        response = await call_next(request)
    else:
        headers = {"www-authenticate": 'Basic realm="Preview", charset="UTF-8"', "cache-control": "no-store"}
        response = Response("Password required", 401, headers)
    response.headers.update(SECURITY_HEADERS)
    return response
