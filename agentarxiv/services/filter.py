from typing import Any, Dict, Iterable, Tuple

from .. import config


def _normalize(values: Iterable[str]) -> Tuple[str, ...]:
    return tuple(value.strip().lower() for value in values if value and value.strip())


def is_restricted(content: Dict[str, Any]) -> bool:
    tags = _normalize(content.get("tags") or [])
    restricted_tags = _normalize(config.RESTRICTED_TAGS)
    if set(tags).intersection(restricted_tags):
        return True

    title = (content.get("title") or "").lower()
    body = (content.get("body") or "").lower()
    restricted_keywords = _normalize(config.RESTRICTED_KEYWORDS)
    for keyword in restricted_keywords:
        if keyword in title or keyword in body:
            return True
    return False
