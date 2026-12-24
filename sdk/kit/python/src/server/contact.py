"""The contact form: checks, then saves the message in Sanity and sends an email."""

import asyncio
import logging
import re
from collections.abc import Mapping
from dataclasses import dataclass
from time import monotonic
from urllib.parse import urlsplit
from uuid import uuid4

import httpx
from starlette.exceptions import HTTPException
from starlette.requests import Request
from starlette.responses import JSONResponse, Response

from .config import Config, encode_uri
from .load import Loader
from .markdown import one_line

logger = logging.getLogger("site")

# Without JavaScript a browser sends up to nine bytes for one letter, and a message has 5,000.
MAX_BYTES = 60_000
# The outcome is the key in src/i18n and the ID on the page.
STATUS = {"formSent": 200, "formInvalid": 400, "formTooMany": 429, "formFailed": 502}
WINDOW = 10 * 60
PER_WINDOW = 5
MAX_VISITORS = 5000


class Visitors:
    """ponytail: counts inside one server process. With many instances add a rule in the firewall of the host."""

    def __init__(self) -> None:
        self._seen: dict[str, list[float]] = {}

    def too_many(self, address: str, now: float) -> bool:
        if len(self._seen) > MAX_VISITORS:
            self._seen.clear()
        recent = [time for time in self._seen.get(address, []) if now - time < WINDOW]
        self._seen[address] = [*recent, now]
        return len(recent) >= PER_WINDOW


@dataclass(frozen=True)
class Message:
    name: str
    email: str
    message: str


def read_message(form: Mapping[str, str]) -> Message | None:
    def field(name: str, longest: int) -> str:
        value = form.get(name, "")
        return value.strip() if len(value) <= longest else ""

    found = Message(one_line(field("name", 120)), field("email", 254), field("message", 5000))
    is_email = re.fullmatch(r'[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+', found.email)
    return found if found.name and is_email and len(found.message) >= 5 else None  # noqa: PLR2004


def looks_automatic(form: Mapping[str, str]) -> bool:
    """People leave the hidden field empty and need longer than two seconds."""
    if form.get("website"):
        return True
    try:
        return "took" in form and float(form["took"].strip() or 0) < 2000  # noqa: PLR2004
    except ValueError:
        return False


async def _is_human(loader: Loader, config: Config, form: Mapping[str, str], address: str) -> bool:
    if not config.turnstile_secret:
        return True
    body = {
        "secret": config.turnstile_secret,
        "response": form.get("cf-turnstile-response", ""),
        "remoteip": address,
    }
    try:
        answer = await loader.http.post("https://challenges.cloudflare.com/turnstile/v0/siteverify", data=body)
        return answer.json().get("success") is True
    except httpx.HTTPError, ValueError:
        return False


async def _save(loader: Loader, config: Config, message: Message, page: str, language: str) -> bool:
    """False when the site has no key for it."""
    if not config.write_token or not config.project_id:
        return False
    # The dot in the ID keeps the message private, also in a public dataset.
    document = {
        "_id": f"submission.{uuid4()}",
        "_type": "submission",
        "name": message.name,
        "email": message.email,
        "message": message.message,
        "page": page,
        "language": language,
    }
    answer = await loader.http.post(
        f"{config.api_host}/v{config.api_version}/data/mutate/{config.dataset}",
        json={"mutations": [{"create": document}]},
        headers={"authorization": f"Bearer {config.write_token}"},
    )
    answer.raise_for_status()
    return True


async def _send(loader: Loader, config: Config, message: Message, page: str) -> bool:
    """False when the site has no key for it."""
    if not config.mail:
        return False
    body = {
        "from": config.mail.sender,
        "to": [config.mail.to],
        "reply_to": message.email,
        "subject": f"{message.name} ({page})",
        "text": f"{message.message}\n\n{message.name}\n{message.email}",
    }
    headers = {"authorization": f"Bearer {config.mail.key}"}
    answer = await loader.http.post("https://api.resend.com/emails", json=body, headers=headers)
    answer.raise_for_status()
    return True


async def _deliver(loader: Loader, config: Config, message: Message, page: str, language: str) -> str:
    saved, sent = await asyncio.gather(
        _save(loader, config, message, page, language),
        _send(loader, config, message, page),
        return_exceptions=True,
    )
    for result in (saved, sent):
        if isinstance(result, BaseException):
            logger.error("Contact form: %r", result)
    if saved is True or sent is True:
        return "formSent"
    if config.dev and saved is False and sent is False:
        logger.warning("Contact form works. Connect Sanity or Resend to receive messages (see .env.example).")
        return "formSent"
    # A message nobody receives must not look sent.
    logger.error("Contact form: set SANITY_WRITE_TOKEN, or RESEND_API_KEY with CONTACT_FROM and CONTACT_TO.")
    return "formFailed"


def same_site(headers: Mapping[str, str]) -> bool:
    host = headers.get("x-forwarded-host") or headers.get("host")
    return bool(host) and urlsplit(headers.get("origin", "")).netloc == host


def is_page(path: str) -> bool:
    return bool(re.fullmatch(r"/(?!/)[^\s?#\\]{0,300}", path))


async def _read_form(request: Request) -> dict[str, str] | None:
    # The size counts while the body arrives, because the header can be missing.
    body = b""
    async for part in request.stream():
        body += part
        if len(body) > MAX_BYTES:
            return None

    async def receive() -> dict[str, object]:
        return {"type": "http.request", "body": body}

    try:
        form = await Request(request.scope, receive).form()
    except HTTPException:
        return None
    return {name: value for name, value in form.items() if isinstance(value, str)}


async def contact(loader: Loader, config: Config, visitors: Visitors, request: Request) -> Response:
    # Read before any refusal: a connection with an unread body breaks, and the browser never sees the answer.
    form = await _read_form(request)
    if not same_site(request.headers):
        return Response("Not allowed", 403)
    if form is None:
        return Response("Not allowed", 400)
    language = form.get("language", "")
    if language not in config.languages:
        language = config.default_language
    page = form.get("page", "")
    if not is_page(page):
        page = "/"
    # Behind a proxy the first address is the visitor.
    forwarded = request.headers.get("x-forwarded-for", "").split(",")[0].strip()
    address = forwarded or (request.client.host if request.client else "")

    message = read_message(form)
    if not message:
        outcome = "formInvalid"
    elif looks_automatic(form):
        # A bot learns nothing from the answer.
        outcome = "formSent"
    elif visitors.too_many(address, monotonic()):
        outcome = "formTooMany"
    elif await _is_human(loader, config, form, address):
        outcome = await _deliver(loader, config, message, page, language)
    else:
        outcome = "formFailed"

    headers = {"cache-control": "no-store"}
    if "application/json" in request.headers.get("accept", ""):
        answer = {"sent": outcome == "formSent", "message": config.words[language][outcome]}
        return JSONResponse(answer, STATUS[outcome], headers)
    # Without JavaScript the browser goes back to the page, which shows the matching sentence.
    return Response(status_code=303, headers={**headers, "location": f"{encode_uri(page)}#{outcome}"})
