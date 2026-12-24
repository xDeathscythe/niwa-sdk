"""What becomes of content: Markdown, structured data, rich text, links, pictures and dates."""

from typing import Any

import pytest

from conftest import MakeConfig
from server.config import Config
from server.i18n import country_name, format_date
from server.image import image_source
from server.links import link_href
from server.markdown import page_markdown, rich_text
from server.rich_text import rich_text_parts
from server.seo import alternates, json_for_script, page_seo, structured_data


def block(*children: Any, **more: Any) -> dict[str, Any]:
    spans = [
        {"text": child} if isinstance(child, str) else {"text": child[0], "marks": child[1:]} for child in children
    ]
    return {"_type": "block", "style": "normal", "children": spans, **more}


def html(blocks: list[dict[str, Any]]) -> str:
    return "".join(part.get("html", "[media]") for part in rich_text_parts(blocks))


def test_languages_point_at_each_other_and_one_language_alone_at_nothing(config: Config) -> None:
    first, *others = [language.id for language in config.public_languages]
    if others:
        paths = {first: "/about", others[0]: "/x", "not-public": "/not-public"}
        found = alternates(config, [{"language": language, "path": path} for language, path in paths.items()])
        assert [item["language"] for item in found] == [first, others[0], "x-default"]
    assert alternates(config, [{"language": first, "path": "/about"}]) == []


def test_content_cannot_leave_its_place(config: Config) -> None:
    assert rich_text(config, [block("[x](javascript:1) <b>")]) == "\\[x\\](javascript:1) \\<b\\>"
    assert rich_text(config, [block((" bold ", "strong"))]) == " **bold** "
    assert "</script" not in json_for_script({"a": "</script><script>"})
    assert link_href({"kind": "url", "url": "javascript:alert(1)"}) is None
    assert link_href({"kind": "phone", "phone": "+39 (055) 12-34"}) == "tel:+390551234"
    assert link_href({"kind": "page"}) is None


def test_a_page_has_markdown_and_structured_data(make_config: MakeConfig) -> None:
    config = make_config(SITE_URL="https://www.example.com/")
    page = {
        "_type": "page",
        "_updatedAt": "2026-12-24T09:00:00Z",
        "title": "Care *",
        "path": "/care",
        "language": config.default_language,
        "text": "All about care",
        "sections": [
            {"_type": "anything", "heading": "Numbers", "items": [{"value": "12", "label": "years"}]},
            {
                "_type": "questions",
                "heading": "Ask",
                "items": [{"question": "Why?", "body": [block("So", style="h2")]}],
            },
            {"_type": "x", "links": [{"kind": "page", "path": "/a", "label": "A"}, {"kind": "page", "label": "Gone"}]},
        ],
    }
    site = {"name": "Studio", "metaDescription": "Gardens"}
    assert page_markdown(config, page, site) == (
        "# Care \\*\n\n> All about care\n\n## Numbers\n\n**12** years\n\n## Ask\n\n### Why?\n\n#### So\n\n"
        "[A](https://www.example.com/a)\n\n---\n\nStudio: https://www.example.com/care\n"
    )
    seo = page_seo(config, page, site)
    assert seo["title"] == "Care * | Studio"
    assert seo["canonical"] == "https://www.example.com/care"
    assert seo["markdown"] == "https://www.example.com/care.md"
    graph = structured_data(config, page, site)["@graph"]
    assert [item["@type"] for item in graph] == ["Organization", "WebSite", "WebPage", "BreadcrumbList", "FAQPage"]
    assert graph[-1]["mainEntity"][0]["acceptedAnswer"]["text"] == "So"
    assert not page_seo(make_config(SITE_PASSWORD="a:b"), page, site)["index"]  # noqa: S106


def test_marks_nest_and_text_is_escaped() -> None:
    marks = [
        {"_key": "a", "_type": "textLink", "kind": "url", "url": 'https://x.example/?a&"'},
        {"_key": "gone", "_type": "textLink", "kind": "page"},
    ]
    text = block(("see ", "a"), ("<this>\nnow", "strong", "a"), " or ", ("that", "gone"), style="h2", markDefs=marks)
    assert html([text]) == (
        '<h2><a href="https://x.example/?a&amp;&quot;">see <strong>&lt;this&gt;<br>now</strong></a> or '
        "<span>that</span></h2>"
    )


def test_lists_nest_and_end_before_an_image() -> None:
    def item(text: str, kind: str, level: int) -> dict[str, Any]:
        return block(text, listItem=kind, level=level)

    blocks = [
        item("a", "bullet", 1),
        item("b", "bullet", 2),
        item("c", "bullet", 1),
        item("d", "number", 1),
        {"_type": "media", "kind": "image"},
        item("e", "bullet", 2),
    ]
    assert html(blocks) == (
        "<ul><li>a<ul><li>b</li></ul></li><li>c</li></ul><ol><li>d</li></ol>[media]"
        "<ul><li><ul><li>e</li></ul></li></ul>"
    )


def test_a_picture_is_cut_around_the_hotspot_and_inside_the_crop(config: Config) -> None:
    asset = {"_id": "image-abc-1600x1200-png", "url": "https://cdn.sanity.io/x.png", "width": 1600, "height": 1200}
    picture = {
        "crop": {"top": 0.1, "bottom": 0.05, "left": 0.2, "right": 0},
        "hotspot": {"x": 0.7, "y": 0.4, "width": 0.3, "height": 0.3},
        "asset": asset,
    }
    source = image_source(config, picture, 21 / 9)
    assert source
    assert (source["width"], source["height"]) == (1280, 549)
    address = "https://cdn.sanity.io/images/testproj/production/abc-1600x1200.png"
    assert source["src"] == f"{address}?rect=320,206,1280,549&w=1280&h=549&fit=crop&auto=format"
    assert (source["srcset"] or "").startswith(f"{address}?rect=320,207,1280,547&w=400&h=171")
    seed = image_source(config, {"asset": {**asset, "url": "/seed/pond.png"}})
    assert seed
    assert (seed["src"], seed["srcset"]) == ("/seed/pond.png", None)


@pytest.mark.parametrize(
    ("language", "date", "country"),
    [("en", "October 12, 2026", "Italy"), ("it", "12 ottobre 2026", "Italia")],
)
def test_dates_and_countries_follow_the_language(config: Config, language: str, date: str, country: str) -> None:
    if language not in config.languages:
        pytest.skip(f"no {language}")
    assert format_date(config, "2026-10-12T23:30:00Z", language) == date
    assert format_date(config, "2026-10-12", language) == date
    assert format_date(config, "soon", language) == "soon"
    assert country_name(config, "IT", language) == country
    assert country_name(config, "Italy", language) == "Italy"
