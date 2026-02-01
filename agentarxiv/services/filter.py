from typing import Any, Dict, Iterable, Tuple

from ..config import RESTRICTED_KEYWORDS, RESTRICTED_TAGS


def _normalize(values: Iterable[str]) -> Tuple[str, ...]:
    return tuple(value.strip().lower() for value in values if value and value.strip())


def is_restricted(content: Dict[str, Any]) -> bool:
    tags = _normalize(content.get("tags") or [])
    restricted_tags = _normalize(RESTRICTED_TAGS)
    if set(tags).intersection(restricted_tags):
        return True

    title = (content.get("title") or "").lower()
    body = (content.get("body") or "").lower()
    restricted_keywords = _normalize(RESTRICTED_KEYWORDS)
    for keyword in restricted_keywords:
        if keyword in title or keyword in body:
            return True
    return False
