"""Shows drafts to an editor who comes from the Studio."""

import hmac
from collections.abc import Mapping
from urllib.parse import urljoin, urlsplit

from starlette.responses import Response

from .config import Config
from .load import Loader

COOKIE = "site-preview"


def proof(token: str) -> str:
    """Nobody can make this value without the read token. A new token ends every preview."""
    return hmac.digest(token.encode(), b"preview", "sha256").hex()


def is_preview(config: Config, cookies: Mapping[str, str]) -> bool:
    given = cookies.get(COOKIE, "").encode()
    return bool(config.read_token) and hmac.compare_digest(given, proof(config.read_token or "").encode())


def _set_cookie(config: Config, response: Response, value: str) -> Response:
    # The Studio can be on another domain, and it shows the site in a frame.
    secure = config.origin.startswith("https:")
    site = "Secure; SameSite=None; Partitioned" if secure else "SameSite=Lax"
    end = "" if value else "; Max-Age=0"
    response.headers["set-cookie"] = f"{COOKIE}={value}; Path=/; HttpOnly; {site}{end}"
    return response


async def _is_valid(loader: Loader, secret: str) -> bool:
    """The same check as `@sanity/preview-url-secret`.

    A secret that Sanity made for one signed-in editor in the last hour, or the one of a shared preview.
    """
    query = """count(*[_type == "sanity.previewUrlSecret" && secret == $secret
          && dateTime(_updatedAt) > dateTime(now()) - 3600]
        + *[_id == "sanity-preview-url-secret.share-access" && _type == "sanity.previewUrlShareAccess"
          && secret == $secret]) > 0"""
    return bool(secret.strip()) and await loader.ask("2025-02-19", "raw", query, {"secret": secret}) is True


async def enable(loader: Loader, config: Config, query: Mapping[str, str]) -> Response:
    """The Studio opens this."""
    if not config.read_token:
        return Response("SANITY_READ_TOKEN is missing", 503)
    if not await _is_valid(loader, query.get("sanity-preview-secret", "")):
        return Response("Wrong secret", 401)
    # Only the path is used, so the address cannot lead to another site.
    page = urlsplit(urljoin("http://localhost/", query.get("sanity-preview-pathname", "/"))).path
    to = "/" + config.full(page).removeprefix(config.origin).lstrip("/\\")
    return _set_cookie(config, Response(status_code=307, headers={"location": to}), proof(config.read_token))


def disable(config: Config) -> Response:
    """The Studio opens the address, the bar on the page sends a form."""
    return _set_cookie(config, Response(status_code=303, headers={"location": "/"}), "")
