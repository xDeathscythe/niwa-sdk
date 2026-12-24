"""Turns a page into Markdown.

It reads field names, not section types, so a new section that uses the field factories appears here
without a change.
"""

import re
from collections.abc import Iterable

from .config import Config, Json
from .i18n import format_date
from .links import link_href


def _escape(text: str) -> str:
    return re.sub(r"([\\`*_\[\]<>])", r"\\\1", text)


def one_line(text: str) -> str:
    """White space becomes single spaces."""
    return re.sub(r"\s+", " ", text).strip()


def _line(text: str) -> str:
    return _escape(one_line(text))


def _filled(parts: Iterable[str], separator: str) -> str:
    return separator.join(part for part in parts if part)


def _link(config: Config, link: Json | None) -> str:
    href = link_href(link)
    return f"[{_line(link['label'])}]({config.full(href)})" if link and href and link.get("label") else ""


def _image(config: Config, picture: Json | None) -> str:
    if not picture or "asset" not in picture or not picture.get("alt"):
        return ""
    return f"![{_line(picture['alt'])}]({config.full(picture['asset']['url'])})"


def _span(config: Config, block: Json, child: Json) -> str:
    text, marks = child.get("text", ""), child.get("marks", [])
    core = text.strip()
    if not core:
        return str(text)
    result = f"`{core.replace('`', "'")}`" if "code" in marks else _escape(core)
    if "strong" in marks:
        result = f"**{result}**"
    if "em" in marks:
        result = f"*{result}*"
    href = link_href(next((mark for mark in block.get("markDefs", []) if mark["_key"] in marks), None))
    if href:
        result = f"[{result}]({config.full(href)})"
    return str(text.replace(core, result, 1))


def rich_text(config: Config, blocks: list[Json], deeper: int = 0) -> str:
    """Rich text as Markdown. `deeper` moves headings down when the text sits under another heading."""
    lines: list[str] = []
    number, open_list = 0, ""
    for block in blocks:
        if block.get("_type") == "media":
            lines.append(_image(config, block.get("image")))
            number, open_list = 0, ""
            continue
        text = "".join(_span(config, block, child) for child in block.get("children", [])).replace("\n", "  \n")
        if kind := block.get("listItem"):
            number = number + 1 if kind == "number" else 0
            level = block.get("level", 1)
            row = f"{'  ' * (level - 1)}{f'{number}.' if number else '-'} {text}"
            # Bullets and numbers on the first level are two lists.
            if open_list and (level > 1 or open_list == kind):
                lines[-1] += f"\n{row}"
            else:
                lines.append(row)
            if level == 1 or not open_list:
                open_list = kind
            continue
        number, open_list = 0, ""
        if not text.strip():
            continue
        style = block.get("style", "")
        if heading := re.fullmatch(r"h(\d)", style):
            lines.append(f"{'#' * min(6, int(heading[1]) + deeper)} {text}")
        else:
            lines.append("> " + text.replace("\n", "\n> ") if style == "blockquote" else text)
    return _filled(lines, "\n\n")


def plain_text(blocks: list[Json]) -> str:
    texts = ("".join(child.get("text", "") for child in block.get("children", [])) for block in blocks)
    return _filled(texts, "\n")


def _fields(config: Config, value: Json, level: int) -> str:
    """One section or item, from the names of its fields."""

    def text(name: str) -> str:
        return _line(value[name]) if isinstance(value.get(name), str) else ""

    title = text("heading") or text("question")
    person = _filled([text("person"), text("position")], ", ")
    parts = [
        title and f"{'#' * level} {title}",
        text("value") and f"**{text('value')}** {text('label')}",
        text("quote") and f"> {text('quote')}" + (person and f"\n>\n> {person}"),
        text("text"),
        text("excerpt"),
        _image(config, value),
        _image(config, value.get("image")),
        _image(config, value.get("media", {}).get("image")),
        text("caption"),
        rich_text(config, value.get("body", []), level - 1),
        _filled((_link(config, link) for link in value.get("links", [])), " · "),
        _link(config, value.get("link")),
        *(_fields(config, item, level + 1 if title else level) for item in value.get("items", [])),
        _article_list(config, value.get("articles", [])),
    ]
    return _filled(parts, "\n\n")


def _article_list(config: Config, articles: list[Json]) -> str:
    def row(article: Json) -> str:
        about = f": {_line(article['excerpt'])}" if article.get("excerpt") else ""
        return f"- [{_line(article['title'])}]({config.absolute(article['path'])}){about}"

    return "\n".join(map(row, articles))


def page_markdown(config: Config, page: Json, site: Json) -> str:
    language = page["language"]
    words = config.words[language]
    about = page.get("seo", {}).get("metaDescription") or page.get("excerpt") or page.get("text")
    facts = [
        f"{words['by']} {_line(page['author']['name'])}" if "author" in page else "",
        format_date(config, page["publishedAt"], language) if "publishedAt" in page else "",
        f"{words['validFrom']} {format_date(config, page['validFrom'], language)}" if "validFrom" in page else "",
    ]
    parts = [
        f"# {_line(page['title'])}",
        f"> {_line(about)}" if about else "",
        _filled(facts, " · "),
        *(_fields(config, section, 2) for section in page.get("sections", [])),
        rich_text(config, page.get("body", [])),
        _article_list(config, page.get("articles", [])),
        f"---\n\n{_line(site['name'])}: {config.absolute(page['path'])}",
    ]
    return _filled(parts, "\n\n") + "\n"
