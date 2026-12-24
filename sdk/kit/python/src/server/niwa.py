"""Niwa: the live catalog in the "offers" section. templates/shell.html adds the chat."""

import logging
from copy import copy
from decimal import Decimal

import httpx
from babel.numbers import get_currency_symbol

from .config import Config, Json, Language
from .i18n import own_digits
from .load import Loader

# Niwa keeps amounts in the unit that Stripe charges. Language data disagrees with it for some
# currencies (it writes RSD without decimals), so the number of decimals is never taken from there.
NO_DECIMALS = "BIF CLP DJF GNF JPY KMF KRW MGA PYG RWF VND VUV XAF XOF XPF"
THREE_DECIMALS = "BHD IQD JOD KWD LYD OMR TND"


async def get_offers(loader: Loader, config: Config, language: str) -> list[Json]:
    """Public offers of the store. Empty when Niwa does not answer: the page is made either way."""
    if not config.niwa:
        return []
    try:
        # Five minutes: prices change without a publish in Sanity.
        catalog = await loader.fetch_json(f"{config.niwa.base}/api/stores/{config.niwa.store}", 300)
        return read_offers(config, catalog, language)
    except (httpx.HTTPError, ValueError, KeyError) as error:
        logging.getLogger("site").warning("Niwa offers: %r", error)
        return []


def _format_price(language: Language, currency: str, low: Decimal, high: Decimal, places: int) -> str:
    """One price, or the lowest and the highest."""
    data = language.data

    shape = copy(data.decimal_formats[None])
    shape.frac_prec = (places, places)

    def number(value: Decimal) -> str:
        grouped = value >= language.group_from
        return own_digits(language, shape.apply(value, data, group_separator=grouped, numbering_system="default"))

    symbol = get_currency_symbol(currency, data)
    pattern = data.currency_formats["standard"]
    before: str = pattern.prefix[0].replace("¤", symbol)
    after: str = pattern.suffix[0].replace("¤", symbol)
    # Letters keep a distance to the number: "€20", but "RSD 20".
    if before[-1:].isalpha():
        before += "\u00a0"
    if after[:1].isalpha():
        after = "\u00a0" + after
    if low == high:
        return before + number(low) + after
    # Browsers repeat a symbol of one character: "€20 – €30", but "RSD 20–30".
    if len(before + after) > 1:
        return before + number(low) + language.range + number(high) + after
    return f"{before}{number(low)}{after} {language.range.strip()} {before}{number(high)}{after}"


def _price_of(config: Config, amounts: list[int], currency: str, language: str) -> str:
    digits = 0 if currency in NO_DECIMALS else 3 if currency in THREE_DECIMALS else 2
    places = digits if any(amount % 10**digits for amount in amounts) else 0
    low, high = (Decimal(amount).scaleb(-digits) for amount in (min(amounts), max(amounts)))
    return _format_price(config.languages[language], currency, low, high, places)


def _is_web_address(url: str) -> bool:
    try:
        address = httpx.URL(url)
    except httpx.InvalidURL:
        return False
    return bool(address.host) and (address.scheme == "https" or address.host in ("localhost", "127.0.0.1"))


def read_offers(config: Config, catalog: Json, language: str) -> list[Json]:
    """Variants of one product become one card with the range of their prices."""
    currency = catalog.get("store", {}).get("currency")
    if not currency:
        return []
    groups: dict[str, list[Json]] = {}
    for product in catalog.get("products", []):
        group = (product.get("variant") or {}).get("groupId", product["id"])
        groups.setdefault(group, []).append(product)
    return [
        {
            "title": first["title"],
            "price": _price_of(config, [product["price"] for product in products], currency, language),
            "image": first.get("image"),
            "alt": first.get("imageAlt") or "",
            "url": first["url"],
        }
        for products in groups.values()
        if _is_web_address((first := products[0]).get("url") or "")
    ]
