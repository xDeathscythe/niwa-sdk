"""What happens to a request: route, password, webhook, redirects, form and preview."""

import asyncio
from base64 import b64encode

import pytest
from starlette.requests import Request

from conftest import MakeConfig
from server.config import Config, Json
from server.contact import Visitors, _read_form, is_page, looks_automatic, read_message, same_site
from server.content import clean_path, decode_uri, find_redirect
from server.gate import allowed
from server.preview import COOKIE, is_preview, proof
from server.route import (
    ContentFile,
    Invalid,
    Markdown,
    Page,
    Pass,
    Redirect,
    Route,
    preferred_language,
    route,
    wants_markdown,
)
from server.webhook import is_signed


@pytest.mark.parametrize(
    ("accept", "wanted"),
    [
        ("text/markdown", True),
        ("text/markdown, text/html;q=0.9", True),
        ("text/html, text/markdown;q=0.5", False),
        ("text/markdown;q=0", False),
        ("text/html,application/xhtml+xml,*/*;q=0.8", False),
        (None, False),
    ],
)
def test_only_a_client_that_prefers_markdown_gets_it(accept: str | None, wanted: bool) -> None:
    assert wants_markdown(accept) is wanted


def test_addresses_go_to_the_right_place(config: Config) -> None:
    expected: dict[str, Route] = {
        "/about.md": Markdown("/about"),
        "/index.md": Markdown("/"),
        "/api/contact": Pass(),
        "/studio/structure": Pass(),
        "/logo.svg": Pass(),
        "/%E0%A4%A": Invalid(),
        "/llms.txt": ContentFile("llms.txt", config.default_language),
        "/none/llms.txt": Page(),
        "/about": Page(),
        "/about/": Redirect("/about", 308),
        # A redirect stays on this site.
        "//evil.example/": Invalid(),
        "/\\evil.example/x": Invalid(),
    }
    for path, wanted in expected.items():
        assert route(config, path, "", {}) == wanted, path


def test_the_homepage_follows_the_browser_language_only_on_arrival(config: Config) -> None:
    if len(config.public_languages) == 1:
        pytest.skip("one language")
    other = config.public_languages[1].id
    headers = {"accept-language": f"{other}-XX,{config.default_language};q=0.5"}
    assert route(config, "/", "a=1", headers) == Redirect(f"/{other}?a=1", 307)
    assert route(config, "/", "", {**headers, "sec-fetch-site": "same-origin"}) == Page()
    assert route(config, "/about", "", headers) == Page()
    assert route(config, f"/{config.default_language}/about", "", {}) == Redirect("/about", 308)
    assert route(config, f"/{config.default_language}//evil.example/x", "", {}) == Redirect("/evil.example/x", 308)


@pytest.mark.parametrize(
    ("header", "available", "best"),
    [
        ("fr;q=0.9, it;q=0.8, en;q=0.2", ["en", "it"], "it"),
        ("sr-Latn-RS", ["en", "sr", "sr-Latn"], "sr-Latn"),
        ("sr-RS", ["en", "sr-Latn"], "sr-Latn"),
        ("de", ["en", "it"], None),
        ("*", ["en", "it"], None),
        (None, ["en", "it"], None),
    ],
)
def test_the_best_language_wins_not_the_first(header: str | None, available: list[str], best: str | None) -> None:
    assert preferred_language(header, available) == best


def test_the_password_is_asked_everywhere_except_on_the_signed_webhook(config: Config, make_config: MakeConfig) -> None:
    def basic(text: str) -> str:
        return f"Basic {b64encode(text.encode()).decode()}"

    assert allowed(config, "/", "")
    locked = make_config(SITE_PASSWORD="client:p:ä")  # noqa: S106
    assert allowed(locked, "/", basic("client:p:ä"))
    assert not allowed(locked, "/", "")
    assert not allowed(locked, "/", basic("client:"))
    assert not allowed(locked, "/", "Basic a")
    assert allowed(locked, "/api/revalidate", "")


def test_the_webhook_refuses_a_message_without_a_signature() -> None:
    # Made with encodeSignatureHeader("{}", 1700000000000, "secret") of @sanity/webhook.
    good = "t=1700000000000,v1=g5khbRESh-O7KOJcD08x3_34McaMnuK5bC9nybgdNBs"
    assert is_signed("secret", good, b"{}")
    assert not is_signed("secret", good, b"{ }")
    assert not is_signed("other", good, b"{}")
    assert not is_signed("secret", "", b"{}")


def test_a_redirect_works_with_and_without_a_slash_at_the_end() -> None:
    redirects: list[Json] = [
        {"from": "/blog/", "to": "/über"},
        {"from": "/away", "to": "//evil.example"},
        {"from": "/soon", "to": "https://example.com/a%20b", "permanent": False},
    ]
    assert find_redirect(redirects, "/blog") == ("/%C3%BCber", True)
    assert find_redirect(redirects, "/away") is None
    assert find_redirect(redirects, "/soon") == ("https://example.com/a%20b", False)
    assert find_redirect(redirects, "/nothing") is None


def test_an_address_is_decoded_like_in_a_browser() -> None:
    assert clean_path("/%C3%BCber-uns/") == "/über-uns"
    assert clean_path("/a%2Fb") == "/a%2Fb"
    assert clean_path("/") == "/"
    assert decode_uri("/%E0%A4%A") is None
    assert decode_uri("/%") is None


def test_the_form_accepts_people_and_slows_down_everybody_else() -> None:
    person = {"name": " Ana\nBell ", "email": "ana@example.com", "message": "Hello there"}
    message = read_message(person)
    assert message
    assert message.name == "Ana Bell"
    for wrong in (
        {"email": "ana"},
        {"email": "a@b.co\nBcc: c@d.co"},
        {"message": "Hi"},
        {"name": ""},
        {"message": "x" * 5001},
    ):
        assert read_message(person | wrong) is None, wrong
    assert not looks_automatic(person)
    assert looks_automatic({"website": "x"})
    assert looks_automatic({"took": "900"})
    visitors = Visitors()
    assert [visitors.too_many("192.0.2.1", 0) for _ in range(7)] == [False] * 5 + [True] * 2
    assert not visitors.too_many("192.0.2.1", 11 * 60)


def test_a_form_comes_from_this_site_and_goes_back_to_it() -> None:
    assert same_site({"origin": "http://example.com:3000", "host": "example.com:3000"})
    assert not same_site({"origin": "https://evil.example", "host": "example.com"})
    assert not same_site({"origin": "null", "host": "example.com"})
    assert is_page("/it/über")
    for path in ("//evil.example", "https://evil.example", "/a b", "/\\evil.example"):
        assert not is_page(path), path


@pytest.mark.parametrize(("size", "read"), [(20, True), (70_000, False)])
def test_a_form_has_a_limit_also_without_a_length_in_the_header(size: int, read: bool) -> None:
    async def receive() -> dict[str, object]:
        return {"type": "http.request", "body": b"name=" + b"x" * size}

    scope = {"type": "http", "headers": [(b"content-type", b"application/x-www-form-urlencoded")]}
    form = asyncio.run(_read_form(Request(scope, receive)))
    assert form == ({"name": "x" * size} if read else None)


def test_a_preview_needs_the_read_token(config: Config, make_config: MakeConfig) -> None:
    editor = make_config(SANITY_READ_TOKEN="token")  # noqa: S106
    assert is_preview(editor, {COOKIE: proof("token")})
    assert not is_preview(editor, {COOKIE: proof("other")})
    assert not is_preview(editor, {COOKIE: "é"})
    assert not is_preview(editor, {})
    assert not is_preview(config, {COOKIE: proof("")})
