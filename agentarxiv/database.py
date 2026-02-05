import sqlite3
from typing import Iterator

from . import config


def get_connection() -> sqlite3.Connection:
    connection = sqlite3.connect(config.DATABASE_PATH, check_same_thread=False)
    connection.row_factory = sqlite3.Row
    connection.execute("PRAGMA busy_timeout = 5000")
    return connection


def init_db(connection: sqlite3.Connection) -> None:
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


def db_session() -> Iterator[sqlite3.Connection]:
    connection = get_connection()
    try:
        yield connection
    finally:
        connection.close()
