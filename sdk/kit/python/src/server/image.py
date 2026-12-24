"""Addresses on the image CDN of Sanity, with the same numbers as `@sanity/image-url`."""

from math import floor
from typing import TypedDict

from .config import Config, Json

SIZES = (400, 640, 828, 1200, 1600, 2000, 2600)


class ImageSource(TypedDict):
    src: str
    srcset: str | None
    width: int
    height: int


def _round(value: float) -> int:
    """JavaScript rounds halves up. `round` of Python takes the even number."""
    return floor(value + 0.5)


def _place(center: float, size: int, start: int, length: int) -> int:
    """Moves a part of the picture over the hotspot, then back inside the crop."""
    wanted = max(0, _round(_round(center) - size / 2))
    return max(start, min(wanted, start + length - size))


def _image_url(config: Config, picture: Json, width: int, height: int) -> str:
    """One picture of an exact size: the largest part with that shape, around the hotspot, inside the crop."""
    asset = picture["asset"]
    # Seed images are plain files without a resizing service.
    if asset["url"].startswith("/"):
        return str(asset["url"])
    name, _, kind = asset["_id"].removeprefix("image-").rpartition("-")
    crop, hotspot = picture.get("crop", {}), picture.get("hotspot", {})
    full_width, full_height = asset["width"], asset["height"]
    left, top = _round(crop.get("left", 0) * full_width), _round(crop.get("top", 0) * full_height)
    crop_width = _round(full_width - crop.get("right", 0) * full_width - left)
    crop_height = _round(full_height - crop.get("bottom", 0) * full_height - top)
    ratio = width / height
    if crop_width / crop_height > ratio:
        part = _round(crop_height * ratio)
        rect = (_place(hotspot.get("x", 0.5) * full_width, part, left, crop_width), top, part, crop_height)
    else:
        part = _round(crop_width / ratio)
        rect = (left, _place(hotspot.get("y", 0.5) * full_height, part, top, crop_height), crop_width, part)
    cut = "" if rect == (0, 0, full_width, full_height) else f"rect={','.join(map(str, rect))}&"
    return (
        f"https://cdn.sanity.io/images/{config.project_id or 'demo'}/{config.dataset}/{name}.{kind}"
        f"?{cut}w={width}&h={height}&fit=crop&auto=format"
    )


def image_source(config: Config, picture: Json | None, ratio: float | None = None) -> ImageSource | None:
    """Addresses of one image in several widths, cut the way the editor set it."""
    if not picture or "asset" not in picture:
        return None
    asset, crop = picture["asset"], picture.get("crop", {})
    full_width = _round(asset["width"] * (1 - crop.get("left", 0) - crop.get("right", 0)))
    full_height = _round(asset["height"] * (1 - crop.get("top", 0) - crop.get("bottom", 0)))

    def height(width: int) -> int:
        return _round(width / ratio if ratio else width * full_height / full_width)

    def at(width: int) -> str:
        return _image_url(config, picture, width, height(width))

    largest = min(full_width, SIZES[-1])
    widths = [*(size for size in SIZES if size < largest), largest]
    width = min(full_width, 1600)
    plain = asset["url"].startswith("/")
    return {
        "src": at(width),
        "srcset": None if plain else ", ".join(f"{at(size)} {size}w" for size in widths),
        "width": width,
        "height": height(width),
    }


def share_image(config: Config, picture: Json | None) -> Json | None:
    """1200 by 630 around the hotspot, for link previews."""
    if not picture or "asset" not in picture:
        return None
    url = config.full(_image_url(config, picture, 1200, 630))
    return {"url": url, "width": 1200, "height": 630, "alt": picture.get("alt", "")}
