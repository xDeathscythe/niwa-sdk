"""Answers every address that is not an API: pages, files made from content, files on disk and the Studio."""

import logging
from http import HTTPStatus
from typing import Any, assert_never

import httpx
import jinja2
from starlette.exceptions import HTTPException
from starlette.requests import Request
from starlette.responses import HTMLResponse, PlainTextResponse, RedirectResponse, Response
from starlette.staticfiles import StaticFiles

from . import files
from .config import Config, Json
from .content import clean_path, get_page, get_redirect, get_site
from .load import Loader
from .preview import is_preview
from .route import ContentFile, Invalid, Markdown, Page, Pass, Redirect, route
from .seo import json_for_script, page_seo, structured_data

STUDIO_MISSING = 'Run "npm run setup" to connect a Sanity project, then "npm run studio".'


class Pages:
    def __init__(self, config: Config, loader: Loader, templates: jinja2.Environment) -> None:
        self.config = config
        self.loader = loader
        self.templates = templates
        self.public = StaticFiles(directory="public")

    async def answer(self, request: Request) -> Response:
        path = request.scope["raw_path"].decode("latin-1")
        try:
            return await self._respond(request, path)
        except (httpx.HTTPError, ValueError, KeyError, TypeError, jinja2.TemplateError) as error:
            logging.getLogger("site").exception("%s", path, exc_info=error)
            language = self.config.language_of(path)
            context = {"language": language, "t": self.config.words[language]}
            return self._html("error.html", context, HTTPStatus.SERVICE_UNAVAILABLE, "no-store")

    async def _respond(self, request: Request, path: str) -> Response:
        draft = is_preview(self.config, request.cookies)
        match route(self.config, path, request.url.query, request.headers):
            case Invalid():
                return PlainTextResponse("Bad request", 400)
            case Redirect(to, status):
                # The redirect of the homepage depends on the visitor.
                return Response(status_code=status, headers={"location": to, "cache-control": "no-store"})
            case Markdown(page):
                return await files.markdown(self.loader, self.config, page)
            case ContentFile(name, language):
                return await self._content_file(name, language, path)
            case Pass():
                return await self._file(request, path, draft)
            case Page():
                return await self._page(clean_path(path), draft)
            case never:
                assert_never(never)

    async def _content_file(self, name: str, language: str, path: str) -> Response:
        if name == "llms.txt":
            return await files.llms(self.loader, self.config, language)
        # kit:blog
        if name == "feed.xml":
            from .feed import feed

            return await feed(self.loader, self.config, language)
        # /kit:blog
        return await self._page(clean_path(path), draft=False)

    async def _file(self, request: Request, path: str, draft: bool) -> Response:
        if path == "/sitemap.xml":
            return await files.sitemap(self.loader, self.config)
        if path == "/robots.txt":
            return files.robots(self.config)
        if path.startswith("/api/"):
            return files.missing()
        if response := await self._public_file(request, request.url.path):
            return response
        if path == "/studio" or path.startswith("/studio/"):
            # The Studio is one page that reads the rest of the address itself.
            index = await self._public_file(request, "/studio/index.html")
            return index or PlainTextResponse(STUDIO_MISSING)
        # An old address such as /about.html can have a redirect.
        return await self._page(clean_path(path), draft)

    async def _public_file(self, request: Request, path: str) -> Response | None:
        """A file in public/. The names stay the same after a deploy, so the browser asks each time."""
        try:
            response = await self.public.get_response(path.lstrip("/"), request.scope)
        except HTTPException, OSError:
            return None
        response.headers["cache-control"] = "no-cache"
        return response

    async def _page(self, path: str, draft: bool) -> Response:
        config, loader = self.config, self.loader
        language = config.language_of(path)
        page = await get_page(loader, config, path, draft)
        # The site document is not published yet when there is none.
        site = await get_site(loader, config, language, draft) or {"name": "Website"}
        if not page:
            if moved := await get_redirect(loader, config, path):
                to, permanent = moved
                return RedirectResponse(to, 308 if permanent else 307)
            return self._html("not-found.html", self._shared(site, {}, language, draft), HTTPStatus.NOT_FOUND)
        context = self._shared(site, page, language, draft) | {
            "page": page,
            "seo": page_seo(config, page, site),
            "structured": json_for_script(structured_data(config, page, site)),
        }
        # kit:niwa
        if any(section["_type"] == "offers" for section in page.get("sections", [])):
            from .niwa import get_offers

            context["offers"] = await get_offers(loader, config, language)
        # /kit:niwa
        caching = "private, no-store" if draft else "public, max-age=0, must-revalidate"
        return self._html("page.html", context, HTTPStatus.OK, caching)

    def _shared(self, site: Json, page: Json, language: str, draft: bool) -> dict[str, Any]:
        """What templates/shell.html needs around every page."""
        config = self.config
        translations = {item["language"]: item["path"] for item in page.get("translations", [])}
        return {
            "language": language,
            "t": config.words[language],
            "home": config.home_path(language),
            "site": site,
            "languages": [
                {"id": item.id, "title": item.title, "path": translations.get(item.id, config.home_path(item.id))}
                for item in config.public_languages
            ],
            "preview": draft,
            "turnstile_key": config.turnstile_key,
            # kit:niwa
            "niwa": config.niwa and {"src": f"{config.niwa.base}/embed.js", "store": config.niwa.store},
            # /kit:niwa
        }

    def _html(self, template: str, context: dict[str, Any], status: HTTPStatus, caching: str = "no-store") -> Response:
        body = self.templates.get_template(template).render(context)
        # The same address answers with Markdown.
        return HTMLResponse(body, status, {"cache-control": caching, "vary": "Accept"})
