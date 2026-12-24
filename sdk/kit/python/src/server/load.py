"""Reads content. Answers stay in the memory of the process until the webhook clears them."""

import json
from collections.abc import Awaitable, Callable
from dataclasses import dataclass
from time import monotonic
from typing import Any

import httpx

from .config import Config, Json

# For articles with a future date: nothing is published at that moment, so no webhook comes.
HOUR = 3600


@dataclass(frozen=True)
class Answer:
    value: Any
    until: float
    # Comes from Sanity, so the webhook clears it.
    content: bool


def without_nulls(value: Any) -> Any:
    """GROQ writes null for a field without a value. Without these, `get` with a default always works."""
    if isinstance(value, list):
        return [without_nulls(item) for item in value if item is not None]
    if isinstance(value, dict):
        return {name: without_nulls(item) for name, item in value.items() if item is not None}
    return value


class Loader:
    def __init__(self, config: Config) -> None:
        self.http = httpx.AsyncClient(timeout=8)
        self._config = config
        self._answers: dict[str, Answer] = {}
        # Counts how often the webhook cleared the cache.
        self._cleared = 0

    async def load(self, query: str, params: Json, draft: bool = False) -> Any:
        """The one function that reads content. A preview neither reads nor fills the cache."""
        version = self._config.api_version
        if draft:
            return await self.ask(version, "drafts", query, params)
        return await self._remember(
            query + json.dumps(params), HOUR, True, lambda: self.ask(version, "published", query, params)
        )

    async def ask(self, version: str, perspective: str, query: str, params: Json) -> Any:
        config = self._config
        headers = {"authorization": f"Bearer {config.read_token}"} if config.read_token else {}
        answer = await self.http.post(
            f"{config.api_host}/v{version}/data/query/{config.dataset}",
            params={"perspective": perspective},
            json={"query": query, "params": params},
            headers=headers,
        )
        return without_nulls(answer.raise_for_status().json()["result"])

    # kit:niwa
    async def fetch_json(self, url: str, seconds: float) -> Any:
        """JSON from another service, kept for some seconds."""

        async def make() -> Any:
            return (await self.http.get(url)).raise_for_status().json()

        return await self._remember(url, seconds, False, make)

    # /kit:niwa
    async def _remember(self, key: str, seconds: float, content: bool, make: Callable[[], Awaitable[Any]]) -> Any:
        saved = self._answers.get(key)
        if saved and saved.until > monotonic():
            return saved.value
        cleared = self._cleared
        value = await make()
        # Any visitor can ask for pages that do not exist, so "nothing" is not kept. An answer from
        # before the last publish is not kept either.
        if value is not None and cleared == self._cleared:
            self._answers[key] = Answer(value, monotonic() + seconds, content)
        return value

    def clear_content(self) -> None:
        self._answers = {key: answer for key, answer in self._answers.items() if not answer.content}
        self._cleared += 1
