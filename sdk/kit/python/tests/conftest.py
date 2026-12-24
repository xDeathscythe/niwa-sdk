from collections.abc import Callable

import pytest

from server.config import Config

type MakeConfig = Callable[..., Config]


@pytest.fixture
def make_config() -> MakeConfig:
    """A config with the real languages of the site: `make_config(SITE_PASSWORD="a:b")`."""
    return lambda **settings: Config.read({"SANITY_PROJECT_ID": "testproj", **settings})


@pytest.fixture
def config(make_config: MakeConfig) -> Config:
    return make_config()
