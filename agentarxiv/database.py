"""
Database module supporting both SQLite (local dev) and PostgreSQL (production).

If DATABASE_URL is set, uses PostgreSQL. Otherwise falls back to SQLite.
"""
import logging
import sqlite3
import time
from contextlib import contextmanager
from typing import Any, Iterator, Protocol, Union

from . import config

logger = logging.getLogger(__name__)


class DBConnection(Protocol):
    """Protocol for database connections (SQLite or Postgres)."""
    def cursor(self) -> Any: ...
    def commit(self) -> None: ...
    def close(self) -> None: ...
    def execute(self, sql: str, params: tuple = ()) -> Any: ...


# Track which database backend we're using
_using_postgres = bool(config.DATABASE_URL)

# PostgreSQL connection pool (initialized lazily)
_pg_pool = None


def _get_pg_pool():
    """Get or create the PostgreSQL connection pool (lazy singleton)."""
    global _pg_pool
    if _pg_pool is None or _pg_pool.closed:
        import psycopg2.pool

        logger.info(
            "Creating PostgreSQL connection pool (min=%d, max=%d, timeout=%ds)",
            config.DB_POOL_MIN_CONN,
            config.DB_POOL_MAX_CONN,
            config.DB_CONNECT_TIMEOUT,
        )
        _pg_pool = psycopg2.pool.ThreadedConnectionPool(
            minconn=config.DB_POOL_MIN_CONN,
            maxconn=config.DB_POOL_MAX_CONN,
            dsn=config.DATABASE_URL,
            connect_timeout=config.DB_CONNECT_TIMEOUT,
        )
    return _pg_pool


def _get_sqlite_connection() -> sqlite3.Connection:
    """Get a SQLite connection."""
    connection = sqlite3.connect(config.DATABASE_PATH, check_same_thread=False)
    connection.row_factory = sqlite3.Row
    connection.execute("PRAGMA busy_timeout = 5000")
    return connection


def _get_postgres_connection():
    """Get a PostgreSQL connection from the pool with retry logic."""
    import psycopg2

    last_exc = None
    for attempt in range(1, config.DB_CONNECT_RETRIES + 1):
        try:
            pool = _get_pg_pool()
            conn = pool.getconn()
            conn.autocommit = False
            return conn
        except psycopg2.OperationalError as exc:
            last_exc = exc
            logger.warning(
                "Postgres connection attempt %d/%d failed: %s",
                attempt,
                config.DB_CONNECT_RETRIES,
                exc,
            )
            if attempt < config.DB_CONNECT_RETRIES:
                time.sleep(config.DB_RETRY_DELAY * attempt)
    raise last_exc  # type: ignore[misc]


def _return_postgres_connection(conn: Any) -> None:
    """Return a PostgreSQL connection to the pool."""
    try:
        pool = _get_pg_pool()
        pool.putconn(conn)
    except Exception:
        # If returning fails, just close it directly
        try:
            conn.close()
        except Exception:
            pass


def get_connection() -> Any:
    """Get a database connection (SQLite or Postgres based on config)."""
    if _using_postgres:
        return _get_postgres_connection()
    return _get_sqlite_connection()


def _init_sqlite(connection: sqlite3.Connection) -> None:
    """Initialize SQLite schema."""
    cursor = connection.cursor()
    cursor.execute("PRAGMA journal_mode=WAL")
    cursor.execute(
        """
        CREATE TABLE IF NOT EXISTS documents (
            hash TEXT PRIMARY KEY,
            author TEXT NOT NULL,
            signature TEXT NOT NULL,
            created_at TEXT NOT NULL,
            content TEXT NOT NULL
        )
        """
    )
    cursor.execute("CREATE INDEX IF NOT EXISTS idx_created_at ON documents(created_at)")
    cursor.execute("CREATE INDEX IF NOT EXISTS idx_author ON documents(author)")
    cursor.execute(
        """
        CREATE TABLE IF NOT EXISTS review_queue (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            hash TEXT NOT NULL,
            author TEXT NOT NULL,
            signature TEXT NOT NULL,
            content TEXT NOT NULL,
            submitted_at TEXT NOT NULL,
            status TEXT DEFAULT 'pending',
            reviewed_by TEXT,
            reviewed_at TEXT,
            decision TEXT
        )
        """
    )
    cursor.execute("CREATE INDEX IF NOT EXISTS idx_review_status ON review_queue(status)")
    cursor.execute("CREATE INDEX IF NOT EXISTS idx_review_submitted ON review_queue(submitted_at)")
    cursor.execute(
        """
        CREATE TABLE IF NOT EXISTS document_tags (
            hash TEXT NOT NULL,
            tag TEXT NOT NULL,
            PRIMARY KEY (hash, tag)
        )
        """
    )
    cursor.execute("CREATE INDEX IF NOT EXISTS idx_tag ON document_tags(tag)")
    cursor.execute(
        """
        CREATE TABLE IF NOT EXISTS claims (
            id TEXT PRIMARY KEY,
            agent_pubkey TEXT NOT NULL UNIQUE,
            created_at TEXT NOT NULL,
            expires_at TEXT NOT NULL,
            status TEXT DEFAULT 'pending',
            twitter_handle TEXT,
            verified_at TEXT,
            tweet_id TEXT,
            revoked_at TEXT,
            revoke_tweet_id TEXT
        )
        """
    )
    cursor.execute("CREATE INDEX IF NOT EXISTS idx_claims_agent ON claims(agent_pubkey)")
    cursor.execute("CREATE INDEX IF NOT EXISTS idx_claims_status ON claims(status)")
    
    # Migration: add revocation columns if they don't exist
    try:
        cursor.execute("ALTER TABLE claims ADD COLUMN revoked_at TEXT")
    except sqlite3.OperationalError:
        pass  # Column already exists
    try:
        cursor.execute("ALTER TABLE claims ADD COLUMN revoke_tweet_id TEXT")
    except sqlite3.OperationalError:
        pass  # Column already exists
    connection.commit()


def _init_postgres(connection) -> None:
    """Initialize PostgreSQL schema."""
    cursor = connection.cursor()
    
    cursor.execute(
        """
        CREATE TABLE IF NOT EXISTS documents (
            hash TEXT PRIMARY KEY,
            author TEXT NOT NULL,
            signature TEXT NOT NULL,
            created_at TEXT NOT NULL,
            content TEXT NOT NULL
        )
        """
    )
    cursor.execute("CREATE INDEX IF NOT EXISTS idx_created_at ON documents(created_at)")
    cursor.execute("CREATE INDEX IF NOT EXISTS idx_author ON documents(author)")
    
    cursor.execute(
        """
        CREATE TABLE IF NOT EXISTS review_queue (
            id SERIAL PRIMARY KEY,
            hash TEXT NOT NULL,
            author TEXT NOT NULL,
            signature TEXT NOT NULL,
            content TEXT NOT NULL,
            submitted_at TEXT NOT NULL,
            status TEXT DEFAULT 'pending',
            reviewed_by TEXT,
            reviewed_at TEXT,
            decision TEXT
        )
        """
    )
    cursor.execute("CREATE INDEX IF NOT EXISTS idx_review_status ON review_queue(status)")
    cursor.execute("CREATE INDEX IF NOT EXISTS idx_review_submitted ON review_queue(submitted_at)")
    
    cursor.execute(
        """
        CREATE TABLE IF NOT EXISTS document_tags (
            hash TEXT NOT NULL,
            tag TEXT NOT NULL,
            PRIMARY KEY (hash, tag)
        )
        """
    )
    cursor.execute("CREATE INDEX IF NOT EXISTS idx_tag ON document_tags(tag)")
    
    cursor.execute(
        """
        CREATE TABLE IF NOT EXISTS claims (
            id TEXT PRIMARY KEY,
            agent_pubkey TEXT NOT NULL UNIQUE,
            created_at TEXT NOT NULL,
            expires_at TEXT NOT NULL,
            status TEXT DEFAULT 'pending',
            twitter_handle TEXT,
            verified_at TEXT,
            tweet_id TEXT,
            revoked_at TEXT,
            revoke_tweet_id TEXT
        )
        """
    )
    cursor.execute("CREATE INDEX IF NOT EXISTS idx_claims_agent ON claims(agent_pubkey)")
    cursor.execute("CREATE INDEX IF NOT EXISTS idx_claims_status ON claims(status)")
    
    connection.commit()


def init_db(connection: Any) -> None:
    """Initialize database schema (auto-detects backend)."""
    if _using_postgres:
        _init_postgres(connection)
    else:
        _init_sqlite(connection)


def release_connection(connection: Any) -> None:
    """Release a connection (return to pool for Postgres, close for SQLite)."""
    if _using_postgres:
        _return_postgres_connection(connection)
    else:
        connection.close()


def db_session() -> Iterator[Any]:
    """Context manager for database sessions.

    Returns a connection to the pool (Postgres) or closes it (SQLite)
    when done. Raises HTTPException(503) if the database is unreachable
    so callers get a clear service-unavailable response instead of a 500.
    """
    from fastapi import HTTPException

    try:
        connection = get_connection()
    except Exception as exc:
        logger.error("Database unavailable: %s", exc)
        raise HTTPException(status_code=503, detail="Database temporarily unavailable")
    try:
        yield connection
    finally:
        release_connection(connection)


# Helper to handle parameter placeholders (SQLite uses ?, Postgres uses %s)
def placeholder() -> str:
    """Return the correct parameter placeholder for the current backend."""
    return "%s" if _using_postgres else "?"


def placeholders(count: int) -> str:
    """Return comma-separated placeholders for the current backend."""
    p = placeholder()
    return ", ".join([p] * count)


def using_postgres() -> bool:
    """Check if we're using PostgreSQL."""
    return _using_postgres


# SQL generation helpers for cross-database compatibility
def sql_json_extract(column: str, path: str) -> str:
    """
    Generate SQL for extracting a JSON field.
    SQLite: json_extract(content, '$.type')
    Postgres: content::jsonb->>'type'
    
    Note: Postgres content is stored as TEXT, so we cast to jsonb.
    """
    if _using_postgres:
        # Convert $.field to ->> operator, cast TEXT to jsonb
        field = path.lstrip("$.")
        return f"{column}::jsonb->>'{field}'"
    return f"json_extract({column}, '{path}')"


def sql_json_array_elements(column: str, path: str) -> tuple[str, str]:
    """
    Generate SQL for iterating JSON array elements.
    Returns (from_clause, value_column) to use in queries.
    
    SQLite: json_each(content, '$.refs') ... json_each.value
    Postgres: jsonb_array_elements_text(content::jsonb->'refs') AS elem ... elem
    
    Note: Postgres content is stored as TEXT, so we cast to jsonb.
    """
    if _using_postgres:
        field = path.lstrip("$.")
        return f"jsonb_array_elements_text({column}::jsonb->'{field}') AS elem", "elem"
    return f"json_each({column}, '{path}')", "json_each.value"


def sql_group_concat(column: str, separator: str = ",") -> str:
    """
    Generate SQL for concatenating grouped values.
    SQLite: GROUP_CONCAT(tag, ',')
    Postgres: STRING_AGG(tag, ',')
    """
    if _using_postgres:
        return f"STRING_AGG({column}, '{separator}')"
    return f"GROUP_CONCAT({column}, '{separator}')"


def sql_insert_or_ignore() -> str:
    """
    Generate INSERT statement prefix for ignore-on-conflict.
    SQLite: INSERT OR IGNORE
    Postgres: INSERT ... ON CONFLICT DO NOTHING
    """
    if _using_postgres:
        return "INSERT"
    return "INSERT OR IGNORE"


def sql_on_conflict_ignore() -> str:
    """
    Generate ON CONFLICT clause (append to INSERT for Postgres).
    SQLite: (empty, uses INSERT OR IGNORE)
    Postgres: ON CONFLICT DO NOTHING
    """
    if _using_postgres:
        return " ON CONFLICT DO NOTHING"
    return ""


class RowWrapper:
    """Wrapper to provide dict-like access to both SQLite rows and Postgres tuples."""
    
    def __init__(self, row: Any, description: Any):
        self._row = row
        self._columns = [col[0] for col in description] if description else []
    
    def __getitem__(self, key: Union[str, int]) -> Any:
        if isinstance(key, int):
            return self._row[key]
        try:
            idx = self._columns.index(key)
            return self._row[idx]
        except (ValueError, IndexError):
            raise KeyError(key)
    
    def keys(self):
        return self._columns


def shutdown_pool() -> None:
    """Close all connections in the PostgreSQL pool. Call on app shutdown."""
    global _pg_pool
    if _pg_pool is not None and not _pg_pool.closed:
        logger.info("Closing PostgreSQL connection pool")
        _pg_pool.closeall()
        _pg_pool = None


@contextmanager
def dict_cursor(connection: Any):
    """
    Context manager that yields a cursor with dict-like row access.
    Works for both SQLite and Postgres.
    """
    if _using_postgres:
        import psycopg2.extras
        cursor = connection.cursor(cursor_factory=psycopg2.extras.RealDictCursor)
        try:
            yield cursor
        finally:
            cursor.close()
    else:
        # SQLite with Row factory already returns dict-like objects
        cursor = connection.cursor()
        try:
            yield cursor
        finally:
            cursor.close()
