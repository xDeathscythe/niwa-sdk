"""Portable Text as HTML. Only the tags in this file can come out, and every text is escaped.

Images and videos stay data, because templates/media.html renders them.
"""

from html import escape

from .config import Json
from .links import link_href

DECORATORS = {"strong": "strong", "em": "em", "code": "code", "underline": "u", "strike-through": "s"}
HEADINGS = ("h1", "h2", "h3", "h4", "h5", "h6", "blockquote")


def _tags(block: Json, mark: str) -> tuple[str, str]:
    """The opening tag of a mark and its name. A link without a published page keeps its text."""
    if tag := DECORATORS.get(mark):
        return f"<{tag}>", tag
    link = next((item for item in block.get("markDefs", []) if item["_key"] == mark), None)
    href = link_href(link)
    if not link or not href:
        return "<span>", "span"
    target = ' target="_blank" rel="noopener"' if link.get("newTab") else ""
    return f'<a href="{escape(href)}"{target}>', "a"


def _spans(block: Json) -> str:
    """The text of a block. A mark that several spans share opens once, so a link with a bold word is one link."""
    html = ""
    opened: list[tuple[str, str]] = []
    children: list[Json] = block.get("children", [])

    def close(keep: int) -> str:
        ends = "".join(f"</{tag}>" for _, tag in reversed(opened[keep:]))
        del opened[keep:]
        return ends

    def run(mark: str, start: int) -> int:
        end = start
        while end < len(children) and mark in children[end].get("marks", []):
            end += 1
        return end - start

    ranks = list(DECORATORS)
    for index, child in enumerate(children):
        marks = dict.fromkeys(child.get("marks", []))
        order = sorted(marks, key=lambda mark: (-run(mark, index), ranks.index(mark) + 1 if mark in ranks else 0))
        keep = next((at for at, (mark, _) in enumerate(opened) if mark not in marks), len(opened))
        html += close(keep)
        for mark in order:
            if all(name != mark for name, _ in opened):
                start, tag = _tags(block, mark)
                html += start
                opened.append((mark, tag))
        html += escape(child.get("text", "")).replace("\n", "<br>")
    return html + close(0)


def _in_tag(block: Json) -> str:
    style = block.get("style")
    tag = style if style in HEADINGS else "p"
    return f"<{tag}>{_spans(block)}</{tag}>"


class _Writer:
    def __init__(self) -> None:
        self.parts: list[Json] = []
        self.html = ""
        # The lists that are open, from the outside in.
        self.lists: list[str] = []

    def close_lists(self, keep: int) -> None:
        while len(self.lists) > keep:
            self.html += f"</li></{self.lists.pop()}>"

    def list_item(self, block: Json) -> None:
        tag = "ol" if block["listItem"] == "number" else "ul"
        level = min(max(int(block.get("level", 1)), 1), 10)
        self.close_lists(level)
        if len(self.lists) == level and self.lists[-1] != tag:
            self.close_lists(level - 1)
        if len(self.lists) == level:
            self.html += "</li><li>"
        while len(self.lists) < level:
            self.html += f"<{tag}><li>"
            self.lists.append(tag)
        self.html += _in_tag(block) if block.get("style") in HEADINGS else _spans(block)

    def end_html(self) -> None:
        self.close_lists(0)
        if self.html:
            self.parts.append({"html": self.html})
        self.html = ""


def rich_text_parts(blocks: list[Json]) -> list[Json]:
    writer = _Writer()
    for block in blocks:
        if block.get("_type") == "media":
            writer.end_html()
            writer.parts.append({"media": block})
        elif "listItem" in block:
            writer.list_item(block)
        else:
            writer.close_lists(0)
            writer.html += _in_tag(block)
    writer.end_html()
    return writer.parts
