import pytest

from server.config import Config
from server.niwa import read_offers

SHOP = "https://shop.example/bowl"


def prices(config: Config, language: str, currency: str, *amounts: int, url: str = SHOP) -> list[str]:
    products = [
        {"id": str(amount), "title": "Bowl", "price": amount, "url": url, "variant": {"groupId": "bowl"}}
        for amount in amounts
    ]
    offers = read_offers(config, {"store": {"currency": currency}, "products": products}, language)
    return [offer["price"].replace("\u00a0", " ") for offer in offers]


@pytest.mark.parametrize(
    ("language", "currency", "amounts", "text"),
    [
        ("en", "EUR", [3250], "€32.50"),
        ("en", "JPY", [1500], "¥1,500"),
        # Language data alone would show 150,000 dinars here.
        ("en", "RSD", [150_000], "RSD 1,500"),
        ("en", "EUR", [2000, 3000], "€20 – €30"),
        ("en", "RSD", [150_000, 240_050], "RSD 1,500.00–2,400.50"),
        ("it", "EUR", [150_000, 1_500_000], "1500-15.000 €"),
    ],
)
def test_offers_keep_the_price_the_shop_charges(
    config: Config, language: str, currency: str, amounts: list[int], text: str
) -> None:
    if language not in config.languages:
        pytest.skip(f"no {language}")
    assert prices(config, language, currency, *amounts) == [text]


def test_an_offer_needs_an_address_and_a_currency(config: Config) -> None:
    language = config.default_language
    assert prices(config, language, "EUR", 1, url="javascript:alert(1)") == []
    assert prices(config, language, "", 1) == []
