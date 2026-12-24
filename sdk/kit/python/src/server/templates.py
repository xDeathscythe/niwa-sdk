"""The functions that templates/ can call. The Rust edition of the kit has the same ones."""

from functools import partial
from typing import Any

from jinja2 import ChainableUndefined, Environment, FileSystemLoader

from .config import Config
from .i18n import country_name, format_date
from .image import image_source
from .links import link_href
from .rich_text import rich_text_parts


def _printed(value: Any) -> Any:
    return "" if value is None else value


def create_environment(config: Config) -> Environment:
    environment = Environment(
        loader=FileSystemLoader("templates"),
        autoescape=True,
        # A change of a template shows at once.
        auto_reload=config.dev,
        trim_blocks=True,
        lstrip_blocks=True,
        # An editor can leave a field empty, and `page.author.name` is then empty too.
        undefined=ChainableUndefined,
        finalize=_printed,
    )
    environment.globals.update(
        link_href=link_href,
        rich_text_parts=rich_text_parts,
        picture_source=partial(image_source, config),
        format_date=partial(format_date, config),
        country_name=partial(country_name, config),
    )
    return environment
