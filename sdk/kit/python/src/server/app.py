"""Connects the addresses with the functions that answer them."""

from collections.abc import AsyncIterator, Awaitable, Callable
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request, Response
from starlette.middleware.gzip import GZipMiddleware

from . import preview, webhook
from .config import Config
from .contact import Visitors, contact
from .gate import guard
from .load import Loader
from .pages import Pages
from .templates import create_environment


def create_app(config: Config) -> FastAPI:
    # One process holds these, the cache included.
    loader = Loader(config)
    visitors = Visitors()
    pages = Pages(config, loader, create_environment(config))

    @asynccontextmanager
    async def lifespan(_: FastAPI) -> AsyncIterator[None]:
        yield
        await loader.http.aclose()

    app = FastAPI(lifespan=lifespan, openapi_url=None, redirect_slashes=False)

    @app.middleware("http")
    async def check_password(request: Request, call_next: Callable[[Request], Awaitable[Response]]) -> Response:
        return await guard(config, request, call_next)

    app.add_middleware(GZipMiddleware)

    @app.post("/api/contact")
    async def post_contact(request: Request) -> Response:
        return await contact(loader, config, visitors, request)

    @app.post("/api/revalidate")
    async def post_revalidate(request: Request) -> Response:
        signature = request.headers.get("sanity-webhook-signature", "")
        return webhook.revalidate(loader, config, signature, await request.body())

    @app.get("/api/draft/enable")
    async def enable_preview(request: Request) -> Response:
        return await preview.enable(loader, config, request.query_params)

    @app.api_route("/api/draft/disable", methods=["GET", "POST"])
    async def disable_preview() -> Response:
        return preview.disable(config)

    @app.api_route("/{path:path}", methods=["GET", "HEAD"])
    async def answer(request: Request) -> Response:
        return await pages.answer(request)

    return app
