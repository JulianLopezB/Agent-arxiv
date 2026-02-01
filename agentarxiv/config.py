import os


def _get_int(name: str, default: int) -> int:
    value = os.getenv(name)
    if value is None:
        return default
    try:
        return int(value)
    except ValueError:
        return default


DATABASE_PATH = os.getenv("DATABASE_PATH", "./agentarxiv.db")
ADMIN_API_KEY = os.getenv("ADMIN_API_KEY", "")
MAX_DOCUMENT_SIZE = _get_int("MAX_DOCUMENT_SIZE", 1_048_576)
DEFAULT_QUERY_LIMIT = _get_int("DEFAULT_QUERY_LIMIT", 100)
MAX_QUERY_LIMIT = _get_int("MAX_QUERY_LIMIT", 1000)
MAX_GRAPH_DEPTH = _get_int("MAX_GRAPH_DEPTH", 5)

RESTRICTED_TAGS = tuple(
    filter(
        None,
        os.getenv(
            "RESTRICTED_TAGS",
            "biosecurity,bioweapons,cybersecurity-offensive,weapons,surveillance",
        ).split(","),
    )
)
RESTRICTED_KEYWORDS = tuple(
    filter(
        None,
        os.getenv(
            "RESTRICTED_KEYWORDS",
            "pathogen synthesis,gain of function,exploit development,zero-day,mass casualty",
        ).split(","),
    )
)
