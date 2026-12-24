"""Dates and country names in the language of the page."""

from datetime import UTC, date, datetime

from babel.dates import format_date as babel_date

from .config import Config, Language


def moment(text: str) -> datetime:
    """A date or a date with time from Sanity, in UTC."""
    time = datetime.fromisoformat(text)
    return time.astimezone(UTC) if time.tzinfo else time.replace(tzinfo=UTC)


def own_digits(language: Language, text: str) -> str:
    return text.translate(dict(zip(map(ord, "0123456789"), language.digits, strict=True)))


def format_date(config: Config, text: str, language: str) -> str:
    """ "October 12, 2026" in the way of the language. A text that is not a date stays as it is."""
    try:
        day: date = moment(text).date()
    except ValueError:
        return text
    own = config.languages[language]
    return own_digits(own, babel_date(day, "long", locale=own.data))


def country_name(config: Config, code: str | None, language: str) -> str | None:
    """The Studio stores a country code, and the reader sees its name. Another text stays as it is."""
    return config.languages[language].data.territories.get(code, code) if code else code
