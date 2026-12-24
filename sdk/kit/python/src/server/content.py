"""The questions the site asks. The fields of the answers are in sanity/types.ts."""

import re

from .config import Config, Json, encode_uri
from .load import Loader

_KEPT = b";/?:@&=+$,#"


def decode_uri(text: str) -> str | None:
    """`decodeURI` of JavaScript: signs with a meaning in an address, such as %2F, stay as they are."""

    def sign(match: re.Match[bytes]) -> bytes:
        # fromhex refuses the empty code of a "%" that stands alone.
        decoded = bytes.fromhex(match[1].decode()) or b"%%"
        if len(decoded) > 1:
            raise ValueError
        return match[0] if decoded in _KEPT else decoded

    try:
        return re.sub(rb"%([0-9A-Fa-f]{2}|)", sign, text.encode()).decode()
    except ValueError:
        return None


def clean_path(path: str) -> str:
    # An address that is not valid stays as it is and finds no page.
    decoded = decode_uri(path)
    return (path if decoded is None else decoded).rstrip("/") or "/"


def find_redirect(redirects: list[Json], path: str) -> tuple[str, bool] | None:
    """Where an old address leads, and whether for good."""
    found = next((item for item in redirects if clean_path(item["from"]) == path), None)
    # The Studio checks this too. Never send a visitor to an address with an unexpected form.
    if not found or not re.match(r"/(?!/)|https://", found["to"]):
        return None
    return encode_uri(decode_uri(found["to"]) or found["to"]), found.get("permanent", True)


async def get_page(loader: Loader, config: Config, path: str, draft: bool = False) -> Json | None:
    params = {"path": path, "language": config.language_of(path), "preview": draft}
    page: Json | None = await loader.load(config.queries["page"], params, draft)
    # A draft can still be without a title.
    return page and {"title": "", **page}


async def get_site(loader: Loader, config: Config, language: str, draft: bool = False) -> Json | None:
    site: Json | None = await loader.load(config.queries["site"], {"language": language}, draft)
    return site and {"name": "", **site}


async def get_inventory(loader: Loader, config: Config) -> list[Json]:
    """Every public page that search engines may list."""
    languages = [language.id for language in config.public_languages]
    params = {"languages": languages, "language": config.default_language}
    items: list[Json] = await loader.load(config.queries["inventory"], params)
    return [item for item in items if not item["noIndex"]]


async def get_redirect(loader: Loader, config: Config, path: str) -> tuple[str, bool] | None:
    return find_redirect(await loader.load(config.queries["redirects"], {}), path)
