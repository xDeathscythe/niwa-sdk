import re

from .config import Json


def link_href(link: Json | None) -> str | None:
    """The address of a link, or None when its page is not published."""
    if not link:
        return None
    match link.get("kind"):
        case "url":
            url: str = link.get("url", "")
            return url if re.match(r"https?://", url, re.IGNORECASE) else None
        case "email":
            return f"mailto:{link['email']}" if link.get("email") else None
        case "phone":
            return f"tel:{re.sub(r'[^0-9+]', '', link['phone'])}" if link.get("phone") else None
        case "file":
            return link.get("file")
        case _:
            anchor = f"#{link['anchor']}" if link.get("anchor") else ""
            return link["path"] + anchor if link.get("path") else None
