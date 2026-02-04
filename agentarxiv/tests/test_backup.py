import datetime as dt
import io
import sqlite3
import tarfile
from pathlib import Path
from typing import Any

from agentarxiv.services.backup import DatabaseBackupService, StoredObject


class FakeStorageClient:
    def __init__(self) -> None:
        self.objects: dict[str, dict[str, Any]] = {}

    def upload_fileobj(self, fileobj: io.BytesIO, key: str, metadata: dict[str, str]) -> None:
        fileobj.seek(0)
        self.objects[key] = {
            "body": fileobj.read(),
            "metadata": metadata,
            "last_modified": dt.datetime.now(dt.timezone.utc),
        }

    def list_objects(self, prefix: str) -> list[StoredObject]:
        objects = []
        for key, data in self.objects.items():
            if prefix and not key.startswith(prefix):
                continue
            objects.append(StoredObject(key=key, last_modified=data["last_modified"]))
        return objects

    def delete_object(self, key: str) -> None:
        self.objects.pop(key, None)


def _create_temp_db(tmp_path: Path) -> str:
    db_path = tmp_path / "test.db"
    connection = sqlite3.connect(db_path)
    try:
        connection.execute("CREATE TABLE IF NOT EXISTS documents (id INTEGER PRIMARY KEY, body TEXT)")
        connection.execute("INSERT INTO documents (body) VALUES (?)", ("hello world",))
        connection.commit()
    finally:
        connection.close()
    return str(db_path)


def test_backup_uploads_archive(tmp_path: Path) -> None:
    db_path = _create_temp_db(tmp_path)
    storage = FakeStorageClient()
    service = DatabaseBackupService(
        db_path,
        bucket="test-bucket",
        prefix="nightly",
        storage_client=storage,
    )

    result = service.perform_backup()
    key = result["key"]
    assert key in storage.objects
    body = storage.objects[key]["body"]
    metadata = storage.objects[key]["metadata"]
    assert metadata["database_path"].endswith("test.db")

    with tarfile.open(fileobj=io.BytesIO(body), mode="r:gz") as archive:
        member = archive.getmember("agentarxiv.db")
        assert member.size > 0


def test_retention_removes_old_backups(tmp_path: Path) -> None:
    db_path = _create_temp_db(tmp_path)
    storage = FakeStorageClient()
    old_key = "nightly/agentarxiv-backup-20240101T000000Z.tar.gz"
    storage.objects[old_key] = {
        "body": b"old",
        "metadata": {},
        "last_modified": dt.datetime.now(dt.timezone.utc) - dt.timedelta(days=60),
    }
    service = DatabaseBackupService(
        db_path,
        bucket="test-bucket",
        prefix="nightly",
        retention_days=30,
        storage_client=storage,
    )

    service.perform_backup()
    assert old_key not in storage.objects
