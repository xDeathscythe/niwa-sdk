"""Files made from content: sitemap.xml, robots.txt, llms.txt and the Markdown pages."""

import re
from html import escape

from starlette.responses import PlainTextResponse, Response

from .config import Config, Json
from .content import clean_path, get_inventory, get_page, get_site
from .load import Loader
from .markdown import one_line, page_markdown
from .seo import alternates


def xml(text: str) -> str:
    # Control characters are not allowed in XML, escaped or not.
    return escape(re.sub(r"[\x00-\x08\x0b\x0c\x0e-\x1f]", "", text))


def answer(body: str, media_type: str) -> Response:
    # No shared cache may keep these files: the webhook could not clear it.
    headers = {"content-type": f"{media_type}; charset=utf-8", "cache-control": "public, max-age=0, must-revalidate"}
    return Response(body, headers=headers)


def missing(text: str = "Not found") -> Response:
    return PlainTextResponse(text, 404, {"cache-control": "no-store"})


async def sitemap(loader: Loader, config: Config) -> Response:
    def row(item: Json) -> str:
        languages = "".join(
            f'<xhtml:link rel="alternate" hreflang="{other["language"]}" href="{xml(other["url"])}"/>'
            for other in alternates(config, item["translations"])
        )
        address = xml(config.absolute(item["path"]))
        return f"<url><loc>{address}</loc><lastmod>{xml(item['_updatedAt'])}</lastmod>{languages}</url>"

    rows = "\n".join(map(row, await get_inventory(loader, config)))
    return answer(
        '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" '
        f'xmlns:xhtml="http://www.w3.org/1999/xhtml">\n{rows}\n</urlset>\n',
        "application/xml",
    )


def robots(config: Config) -> Response:
    rules = "Allow: /\nDisallow: /api/\nDisallow: /studio" if config.indexable else "Disallow: /"
    return answer(f"User-agent: *\n{rules}\n\nSitemap: {config.origin}/sitemap.xml\n", "text/plain")


async def llms(loader: Loader, config: Config, language: str) -> Response:
    """The list of pages for AI agents, in the language of the address: /llms.txt and /it/llms.txt."""
    site = await get_site(loader, config, language)
    if not site or not site.get("serveLlms", True):
        return missing()
    if text := site.get("llms"):
        return answer(text.replace("{origin}", config.origin), "text/plain")

    def row(item: Json) -> str:
        about = f": {one_line(item['description'])}" if item.get("description") else ""
        return f"- [{item['title']}]({config.absolute(item['path'])}){about}"

    pages = [item for item in await get_inventory(loader, config) if item["language"] == language]
    groups = {
        "Pages": [row(item) for item in pages if item["_type"] != "article"],
        "Articles": [row(item) for item in pages if item["_type"] == "article"],
        "Other languages": [
            f"- [{other.title}]({config.origin}{config.home_path(other.id).rstrip('/')}/llms.txt)"
            for other in config.public_languages
            if other.id != language
        ],
    }
    parts = [
        f"# {site['name']}",
        f"> {site.get('metaDescription', '')}",
        "Add .md to the address of a page, or ask for text/markdown, to read it as Markdown.",
        *(f"## {title}\n\n" + "\n".join(rows) for title, rows in groups.items() if rows),
    ]
    return answer("\n\n".join(parts) + "\n", "text/plain")


async def markdown(loader: Loader, config: Config, address: str) -> Response:
    """One page as Markdown, for /about.md and for requests that accept text/markdown."""
    path = clean_path(address)
    page = await get_page(loader, config, path)
    site = await get_site(loader, config, config.language_of(path))
    if not page or not site:
        return missing()
    if not page.get("serveMarkdown", True):
        return missing("This page has no Markdown version")
    response = answer(page_markdown(config, page, site), "text/markdown")
    response.headers["vary"] = "Accept"
    # The HTML page is the one to show in search results.
    response.headers["link"] = f'<{config.absolute(page["path"])}>; rel="canonical"'
    response.headers["content-language"] = page["language"]
    return response
