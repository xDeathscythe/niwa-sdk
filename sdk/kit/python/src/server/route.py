"""Decides what happens to an address before a page is made."""

import re
from collections.abc import Mapping, Sequence
from dataclasses import dataclass

from .config import Config
from .content import decode_uri


@dataclass(frozen=True)
class Redirect:
    to: str
    status: int


@dataclass(frozen=True)
class Markdown:
    path: str


@dataclass(frozen=True)
class ContentFile:
    """llms.txt or feed.xml of one language."""

    name: str
    language: str


@dataclass(frozen=True)
class Pass:
    """A file, the Studio or an API."""


@dataclass(frozen=True)
class Invalid:
    """An address that cannot be read. Answer 400."""


@dataclass(frozen=True)
class Page:
    pass


type Route = Redirect | Markdown | ContentFile | Pass | Invalid | Page


def _weighted(header: str | None) -> dict[str, float]:
    """The entries of an Accept header with their quality."""
    entries: dict[str, float] = {}
    for part in (header or "").split(","):
        name, *options = [option.strip() for option in part.split(";")]
        quality = next((option[2:] for option in options if option.startswith("q=")), "1")
        try:
            entries.setdefault(name.lower(), float(quality))
        except ValueError:
            entries.setdefault(name.lower(), 0)
    entries.pop("", None)
    return entries


def wants_markdown(accept: str | None) -> bool:
    """Agents ask for text/markdown. Browsers never do."""
    quality = _weighted(accept)
    return quality.get("text/markdown", 0) > 0 and quality["text/markdown"] >= quality.get("text/html", 0)


def preferred_language(header: str | None, available: Sequence[str]) -> str | None:
    """The best language of the site for a visitor, or None when none matches."""
    wanted = _weighted(header)
    for tag in sorted((tag for tag in wanted if wanted[tag] > 0), key=lambda tag: -wanted[tag]):
        # sr-Latn-RS finds sr-Latn first. A reader of sr-RS still gets it rather than another language.
        exact = [id for id in available if f"{tag}-".startswith(f"{id.lower()}-")]
        related = [id for id in available if id.lower().split("-")[0] == tag.split("-")[0]]
        if exact or related:
            return max(exact, key=len) if exact else related[0]
    return None


CONTENT_FILES = ("llms.txt", "feed.xml")


def _is_file(path: str) -> bool:
    last = path.rsplit("/", 1)[-1]
    return bool(re.search(r"\.[A-Za-z0-9]+$", last)) and not last.endswith(".md") and last not in CONTENT_FILES


def route(config: Config, path: str, query: str, headers: Mapping[str, str]) -> Route:  # noqa: PLR0911
    # Browsers read "//example.com" and "/\example.com" as the address of another site.
    if decode_uri(path) is None or path.startswith("//") or "\\" in path:
        return Invalid()
    search = f"?{query}" if query else ""
    first, _, rest = path[1:].partition("/")
    if first in ("api", "studio") or _is_file(path):
        return Pass()
    several = len(config.languages) > 1
    # The default language has no prefix, so the prefixed address would be a second copy.
    if several and first == config.default_language:
        return Redirect(f"/{rest.lstrip('/')}{search}", 308)
    if path != "/" and path.endswith("/"):
        return Redirect(path.rstrip("/") + search, 308)
    if path.endswith(".md"):
        page = path.removesuffix(".md")
        return Markdown("/" if page == "/index" else page)
    language = first if several and first in config.languages else config.default_language
    file = path[1:] if language == config.default_language else rest
    if file in CONTENT_FILES:
        return ContentFile(file, language)
    if wants_markdown(headers.get("accept")):
        return Markdown(path)
    # Only the homepage follows the browser language, and only for someone who arrives from outside.
    # Inside the site the visitor has already chosen, so no cookie is needed to remember it.
    if path == "/" and several and headers.get("sec-fetch-site") != "same-origin":
        available = [language.id for language in config.public_languages]
        preferred = preferred_language(headers.get("accept-language"), available)
        if preferred and preferred != config.default_language:
            return Redirect(config.home_path(preferred) + search, 307)
    return Page()
