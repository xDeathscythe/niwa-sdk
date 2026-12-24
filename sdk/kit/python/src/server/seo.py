"""What search engines and link previews read."""

import json

from .config import Config, Json
from .image import share_image
from .markdown import plain_text


def alternates(config: Config, translations: list[Json]) -> list[Json]:
    """Addresses of a page in every language. Empty on a site with one language."""
    public = {language.id for language in config.public_languages}
    paths = {item["language"]: item["path"] for item in translations if item["language"] in public}
    if len(paths) == 1 or not paths:
        return []
    if config.default_language in paths:
        paths["x-default"] = paths[config.default_language]
    return [{"language": language, "url": config.absolute(path)} for language, path in paths.items()]


def page_seo(config: Config, page: Json, site: Json) -> Json:
    """templates/head.html prints it."""
    seo = page.get("seo", {})
    path, language = page["path"], page["language"]
    pictures = (seo.get("shareImage"), page.get("cover"), site.get("shareImage"))
    markdown = "/index.md" if path == "/" else f"{path}.md"
    return {
        "title": seo.get("metaTitle") or f"{page['title']} | {site['name']}",
        "description": seo.get("metaDescription")
        or page.get("excerpt")
        or page.get("text")
        or site.get("metaDescription", ""),
        "canonical": config.absolute(path),
        "index": config.indexable and not seo.get("noIndex"),
        "alternates": alternates(config, page.get("translations", [])),
        "locale": config.languages[language].territory,
        "type": "article" if page["_type"] == "article" else "website",
        "image": next(filter(None, (share_image(config, picture) for picture in pictures)), None),
        "markdown": config.absolute(markdown) if page.get("serveMarkdown", True) else None,
    }


def _filled(value: Json) -> Json:
    return {name: item for name, item in value.items() if item}


def structured_data(config: Config, page: Json, site: Json) -> Json:
    """Structured data. It repeats what the page shows and adds nothing a reader cannot see."""
    origin, url = config.origin, config.absolute(page["path"])
    seo = page_seo(config, page, site)
    organization, website = {"@id": f"{origin}/#organization"}, {"@id": f"{origin}/#website"}
    home = {"title": site["name"], "path": config.home_path(page["language"])}
    logo = site.get("logo", {}).get("asset")
    address = site.get("address", {})
    lines = {
        "streetAddress": address.get("street"),
        "postalCode": address.get("postalCode"),
        "addressLocality": address.get("city"),
        "addressCountry": address.get("country"),
    }
    graph: list[Json] = [
        _filled(
            {
                "@type": "Organization",
                **organization,
                "name": site["name"],
                "url": origin,
                "logo": logo and config.full(logo["url"]),
                "email": site.get("email"),
                "telephone": site.get("phone"),
                "sameAs": site.get("profiles"),
                "address": any(lines.values()) and {"@type": "PostalAddress", **_filled(lines)},
            }
        ),
        {"@type": "WebSite", **website, "url": origin, "name": site["name"], "publisher": organization},
        {
            "@type": "WebPage",
            "@id": url,
            "url": url,
            "name": page["title"],
            "description": seo["description"],
            "inLanguage": page["language"],
            "dateModified": page["_updatedAt"],
            "isPartOf": website,
        },
    ]
    if page["path"] != home["path"]:
        trail = [home, *([page["index"]] if "index" in page else []), page]
        steps = [
            {"@type": "ListItem", "position": at, "name": step["title"], "item": config.absolute(step["path"])}
            for at, step in enumerate(trail, 1)
        ]
        graph.append({"@type": "BreadcrumbList", "itemListElement": steps})
    # kit:blog
    if page["_type"] == "article":
        author = page.get("author")
        article = {
            "@type": "BlogPosting",
            "headline": page["title"],
            "description": page.get("excerpt"),
            "inLanguage": page["language"],
            "datePublished": page.get("publishedAt"),
            "dateModified": page["_updatedAt"],
            "mainEntityOfPage": {"@id": url},
            "publisher": organization,
            "image": seo["image"] and seo["image"]["url"],
            "author": author and _filled({"@type": "Person", "name": author["name"], "url": author.get("url")}),
        }
        graph.append(_filled(article))
    # /kit:blog
    questions = [
        {
            "@type": "Question",
            "name": item.get("question", ""),
            "acceptedAnswer": {"@type": "Answer", "text": plain_text(item.get("body", []))},
        }
        for section in page.get("sections", [])
        if section["_type"] == "questions"
        for item in section.get("items", [])
    ]
    if questions:
        graph.append({"@type": "FAQPage", "@id": f"{url}#questions", "mainEntity": questions})
    return {"@context": "https://schema.org", "@graph": graph}


def json_for_script(value: Json) -> str:
    """JSON for a script element. A closing tag inside the content cannot end the script."""
    return json.dumps(value, ensure_ascii=False).replace("<", "\\u003c")
