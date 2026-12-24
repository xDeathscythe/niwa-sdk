"""Clears the cache when Sanity says that something was published, changed or deleted."""

import hmac
import re
from base64 import urlsafe_b64encode

from starlette.responses import JSONResponse, Response

from .config import Config
from .load import Loader


def is_signed(secret: str, signature: str, body: bytes) -> bool:
    """The header is `t=TIME,v1=SIGNATURE`, and the signature covers `TIME.BODY`."""
    header = re.fullmatch(r"t=(\d+)[, ]+v1=([^, ]+)", signature.strip())
    if not header:
        return False
    digest = hmac.digest(secret.encode(), f"{header[1]}.".encode() + body, "sha256")
    return hmac.compare_digest(urlsafe_b64encode(digest).rstrip(b"="), header[2].encode())


def revalidate(loader: Loader, config: Config, signature: str, body: bytes) -> Response:
    """The filter in scripts/setup.mjs leaves out drafts and messages from the contact form."""
    if not config.webhook_secret:
        return JSONResponse({"error": "SANITY_WEBHOOK_SECRET is missing"}, 503)
    if not is_signed(config.webhook_secret, signature, body):
        return JSONResponse({"error": "Wrong signature"}, 401)
    loader.clear_content()
    return JSONResponse({"cleared": True})
