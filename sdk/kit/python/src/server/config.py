"""Settings from the environment, languages and queries from sanity/export.json, words from src/i18n."""

import json
from collections.abc import Mapping
from dataclasses import dataclass
from pathlib import Path
from typing import Any
from urllib.parse import quote, urljoin, urlsplit

from babel import Locale, UnknownLocaleError

type Json = dict[str, Any]

# The characters that `encodeURI` in JavaScript leaves as they are.
URI_CHARACTERS = ";/?:@&=+$,#-_.!~*'()"


def encode_uri(text: str) -> str:
    return quote(text, safe=URI_CHARACTERS)


class ConfigError(Exception):
    """One sentence for the person who starts the server."""


@dataclass(frozen=True)
class Language:
    id: str
    title: str
    # For link previews, for example `en_US`.
    territory: str
    # Names of months, countries and currencies.
    data: Locale
    # How the language writes numbers: see scripts/export.mjs.
    range: str
    digits: str
    group_from: int
    draft: bool


@dataclass(frozen=True)
class Mail:
    key: str
    sender: str
    to: str


# kit:niwa
@dataclass(frozen=True)
class Niwa:
    store: str
    base: str


# /kit:niwa
@dataclass(frozen=True)
class Config:
    # None shows the example content that `npm run dev` serves.
    project_id: str | None
    dataset: str
    api_host: str
    api_version: str
    read_token: str | None
    write_token: str | None
    webhook_secret: str | None
    # Public address of the site, without a slash at the end.
    origin: str
    password: str | None
    mail: Mail | None
    turnstile_key: str | None
    turnstile_secret: str | None
    # `npm run dev` sets it.
    dev: bool
    languages: dict[str, Language]
    default_language: str
    queries: dict[str, str]
    words: dict[str, dict[str, str]]
    # kit:niwa
    niwa: Niwa | None = None
    # /kit:niwa

    @staticmethod
    def read(environment: Mapping[str, str]) -> Config:
        def get(name: str) -> str | None:
            return environment.get(name) or None

        project_id = get("SANITY_PROJECT_ID")
        api_host = get("SANITY_API_HOST") or (project_id and f"https://{project_id}.api.sanity.io")
        if not api_host:
            raise ConfigError(
                'No Sanity project yet. Connect one with "npm run setup", '
                'or see the example content with "npm run dev".'
            )
        export = _read_json("sanity/export.json")
        languages = {item["id"]: _language(item) for item in export["languages"]}
        site = urlsplit(get("SITE_URL") or "http://localhost:3000")
        if site.scheme not in ("http", "https") or not site.hostname:
            raise ConfigError("SITE_URL is not an address")
        key, sender, to = get("RESEND_API_KEY"), get("CONTACT_FROM"), get("CONTACT_TO")
        # kit:niwa
        store = get("NIWA_STORE")
        # /kit:niwa
        return Config(
            project_id=project_id,
            dataset=get("SANITY_DATASET") or "production",
            api_host=api_host,
            api_version=export["apiVersion"],
            read_token=get("SANITY_READ_TOKEN"),
            write_token=get("SANITY_WRITE_TOKEN"),
            webhook_secret=get("SANITY_WEBHOOK_SECRET"),
            origin=f"{site.scheme}://{site.hostname}" + (f":{site.port}" if site.port else ""),
            password=get("SITE_PASSWORD"),
            mail=Mail(key, sender, to) if key and sender and to else None,
            turnstile_key=get("TURNSTILE_SITE_KEY"),
            turnstile_secret=get("TURNSTILE_SECRET_KEY"),
            dev=get("SITE_DEV") is not None,
            languages=languages,
            default_language=export["defaultLanguage"],
            queries=export["queries"],
            words={id: _read_json(f"src/i18n/{id}.json") for id in languages},
            # kit:niwa
            niwa=Niwa(store, get("NIWA_BASE") or "https://hub.niwachat.com") if store else None,
            # /kit:niwa
        )

    def absolute(self, path: str) -> str:
        return self.origin if path == "/" else self.origin + encode_uri(path)

    def full(self, href: str) -> str:
        """The full address of a link or a file. A sign that is already encoded stays."""
        return quote(urljoin(f"{self.origin}/", href), safe=URI_CHARACTERS + "%")

    @property
    def indexable(self) -> bool:
        """Password-protected copies stay out of search engines."""
        return self.password is None

    @property
    def public_languages(self) -> list[Language]:
        """The languages that visitors and search engines find."""
        return [language for language in self.languages.values() if not language.draft]

    def home_path(self, language: str) -> str:
        return "/" if language == self.default_language else f"/{language}"

    def language_of(self, path: str) -> str:
        """The language of a public address."""
        first = path.split("/")[1] if "/" in path else ""
        return first if first in self.languages else self.default_language


def _read_json(name: str) -> Any:
    try:
        return json.loads(Path(name).read_text(encoding="utf8"))
    except OSError as error:
        raise ConfigError(
            f'{name} is missing. Start the server in the folder of the project, after "npm run build".'
        ) from error


def _language(item: Json) -> Language:
    try:
        data = Locale.parse(item["id"], sep="-")
    except (UnknownLocaleError, ValueError) as error:
        raise ConfigError(f"Babel has no data for the language {item['id']}") from error
    return Language(
        id=item["id"],
        title=item["title"],
        territory=item["locale"],
        data=data,
        range=item["range"],
        digits=item["digits"],
        group_from=item["groupFrom"],
        draft=item.get("draft", False),
    )
