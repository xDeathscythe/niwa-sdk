"""/feed.xml: the newest articles for feed readers, one feed for each language."""

from email.utils import format_datetime

from starlette.responses import Response

from .config import Config, Json
from .content import get_inventory, get_site
from .files import answer, xml
from .i18n import moment
from .load import Loader


async def feed(loader: Loader, config: Config, language: str) -> Response:
    site = await get_site(loader, config, language) or {}
    items = await get_inventory(loader, config)
    articles = [item for item in items if item["_type"] == "article" and item["language"] == language]
    articles.sort(key=lambda item: moment(item["publishedAt"]), reverse=True)

    def row(item: Json) -> str:
        address = xml(config.absolute(item["path"]))
        date = format_datetime(moment(item["publishedAt"]), usegmt=True)
        return (
            f"<item><title>{xml(item['title'])}</title><link>{address}</link><guid>{address}</guid>"
            f"<pubDate>{date}</pubDate><description>{xml(item.get('excerpt', ''))}</description></item>"
        )

    return answer(
        f'<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0"><channel><title>{xml(site.get("name", ""))}'
        f"</title><link>{xml(config.absolute(config.home_path(language)))}</link>"
        f"<description>{xml(site.get('metaDescription', ''))}</description><language>{language}</language>"
        f"{''.join(map(row, articles[:50]))}</channel></rss>\n",
        "application/rss+xml",
    )
