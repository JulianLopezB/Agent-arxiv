import sqlite3

import agentarxiv.config as config
import agentarxiv.database as database


def test_init_db_enables_wal(tmp_path, monkeypatch) -> None:
    db_path = tmp_path / "wal.db"
    monkeypatch.setattr(config, "DATABASE_PATH", str(db_path))
    connection = database.get_connection()
    database.init_db(connection)
    connection.close()

    verify = sqlite3.connect(str(db_path))
    try:
        mode = verify.execute("PRAGMA journal_mode").fetchone()[0]
    finally:
        verify.close()
    assert mode.lower() == "wal"


def test_connection_sets_busy_timeout(tmp_path, monkeypatch) -> None:
    db_path = tmp_path / "busy.db"
    monkeypatch.setattr(config, "DATABASE_PATH", str(db_path))
    connection = database.get_connection()
    try:
        timeout_row = connection.execute("PRAGMA busy_timeout").fetchone()
        timeout = timeout_row[0] if timeout_row else None
    finally:
        connection.close()
    assert timeout == 5000


def test_review_queue_indexes_created(tmp_path, monkeypatch) -> None:
    db_path = tmp_path / "indexes.db"
    monkeypatch.setattr(config, "DATABASE_PATH", str(db_path))
    connection = database.get_connection()
    database.init_db(connection)
    try:
        indexes = connection.execute("PRAGMA index_list('review_queue')").fetchall()
    finally:
        connection.close()
    names = {row[1] for row in indexes}
    assert "idx_review_status" in names
    assert "idx_review_submitted" in names
