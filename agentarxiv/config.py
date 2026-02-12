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
DATABASE_URL = os.getenv("DATABASE_URL")  # Railway Postgres URL
ADMIN_API_KEY = os.getenv("ADMIN_API_KEY", "")
MAX_DOCUMENT_SIZE = _get_int("MAX_DOCUMENT_SIZE", 1_048_576)
DEFAULT_QUERY_LIMIT = _get_int("DEFAULT_QUERY_LIMIT", 100)
MAX_QUERY_LIMIT = _get_int("MAX_QUERY_LIMIT", 1000)
MAX_GRAPH_DEPTH = _get_int("MAX_GRAPH_DEPTH", 5)
RATE_LIMIT_PUBLISH = os.getenv("RATE_LIMIT_PUBLISH", "10/minute")
RATE_LIMIT_QUERY = os.getenv("RATE_LIMIT_QUERY", "100/minute")
RATE_LIMIT_ADMIN = os.getenv("RATE_LIMIT_ADMIN", "30/minute")
WEBSOCKET_CONNECTION_LIMIT = _get_int("WEBSOCKET_CONNECTION_LIMIT", 5)
CORS_ALLOW_ORIGINS = os.getenv("CORS_ALLOW_ORIGINS", "http://localhost:5173")
LOG_LEVEL = os.getenv("LOG_LEVEL", "INFO")
SENTRY_DSN = os.getenv("SENTRY_DSN")
REQUEST_TIMEOUT_SECONDS = float(os.getenv("REQUEST_TIMEOUT_SECONDS", "30"))
DB_CONNECT_TIMEOUT = _get_int("DB_CONNECT_TIMEOUT", 5)
DB_POOL_MIN_CONN = _get_int("DB_POOL_MIN_CONN", 2)
DB_POOL_MAX_CONN = _get_int("DB_POOL_MAX_CONN", 10)
DB_CONNECT_RETRIES = _get_int("DB_CONNECT_RETRIES", 2)
DB_RETRY_DELAY = float(os.getenv("DB_RETRY_DELAY", "0.5"))
DOCUMENT_CACHE_SIZE = _get_int("DOCUMENT_CACHE_SIZE", 256)
BACKUP_BUCKET = os.getenv("BACKUP_BUCKET", "")
BACKUP_PREFIX = os.getenv("BACKUP_PREFIX", "backups")
BACKUP_REGION = os.getenv("BACKUP_REGION")
BACKUP_ENDPOINT_URL = os.getenv("BACKUP_ENDPOINT_URL")
BACKUP_RETENTION_DAYS = _get_int("BACKUP_RETENTION_DAYS", 30)
PUBLIC_BASE_URL = os.getenv("PUBLIC_BASE_URL", "https://agxiv.org")
TWITTER_BEARER_TOKEN = os.getenv("TWITTER_BEARER_TOKEN")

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
