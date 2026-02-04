from __future__ import annotations

import datetime as dt
import io
import os
import sqlite3
import tarfile
import tempfile
from dataclasses import dataclass
from typing import Any, Dict, Iterable, List, Optional

from .. import config

try:
    import boto3
except Exception:  # pragma: no cover - boto3 optional in tests via fakes
    boto3 = None  # type: ignore


@dataclass
class StoredObject:
    key: str
    last_modified: dt.datetime


class StorageClientProtocol:
    def upload_fileobj(self, fileobj: io.BytesIO, key: str, metadata: Dict[str, str]) -> None:  # pragma: no cover - interface
        raise NotImplementedError

    def list_objects(self, prefix: str) -> List[StoredObject]:  # pragma: no cover - interface
        raise NotImplementedError

    def delete_object(self, key: str) -> None:  # pragma: no cover - interface
        raise NotImplementedError


class S3StorageClient(StorageClientProtocol):
    def __init__(
        self,
        bucket: str,
        *,
        region: Optional[str] = None,
        endpoint_url: Optional[str] = None,
    ) -> None:
        if boto3 is None:
            raise RuntimeError("boto3 is required for S3 backups but is not installed")
        self.bucket = bucket
        self.client = boto3.client("s3", region_name=region, endpoint_url=endpoint_url)

    def upload_fileobj(self, fileobj: io.BytesIO, key: str, metadata: Dict[str, str]) -> None:
        extra_args: Dict[str, Any] = {
            "ContentType": "application/gzip",
        }
        if metadata:
            extra_args["Metadata"] = metadata
        fileobj.seek(0)
        self.client.upload_fileobj(fileobj, self.bucket, key, ExtraArgs=extra_args)

    def list_objects(self, prefix: str) -> List[StoredObject]:
        paginator = self.client.get_paginator("list_objects_v2")
        objects: List[StoredObject] = []
        for page in paginator.paginate(Bucket=self.bucket, Prefix=prefix):
            for item in page.get("Contents", []):
                objects.append(
                    StoredObject(
                        key=item["Key"],
                        last_modified=item["LastModified"].astimezone(dt.timezone.utc),
                    )
                )
        return objects

    def delete_object(self, key: str) -> None:
        self.client.delete_object(Bucket=self.bucket, Key=key)


class DatabaseBackupService:
    def __init__(
        self,
        database_path: str,
        *,
        bucket: str,
        prefix: str = "backups",
        retention_days: int = 30,
        storage_client: Optional[StorageClientProtocol] = None,
        region: Optional[str] = None,
        endpoint_url: Optional[str] = None,
    ) -> None:
        if not bucket:
            raise ValueError("bucket is required for backups")
        self.database_path = database_path
        self.bucket = bucket
        self.prefix = prefix.strip("/")
        self.retention_days = retention_days
        self.storage = storage_client or S3StorageClient(
            bucket=bucket,
            region=region,
            endpoint_url=endpoint_url,
        )

    def perform_backup(self) -> Dict[str, Any]:
        timestamp = dt.datetime.now(dt.timezone.utc)
        key = self._build_key(timestamp)
        snapshot_path = self._snapshot_database()
        metadata = {
            "created_at": timestamp.isoformat(),
            "database_path": os.path.abspath(self.database_path),
        }
        try:
            archive = self._create_archive(snapshot_path)
            self.storage.upload_fileobj(archive, key, metadata)
        finally:
            if os.path.exists(snapshot_path):
                os.unlink(snapshot_path)

        deleted = self._enforce_retention(timestamp)
        return {
            "bucket": self.bucket,
            "key": key,
            "metadata": metadata,
            "deleted": deleted,
        }

    def _build_key(self, timestamp: dt.datetime) -> str:
        ts = timestamp.strftime("%Y%m%dT%H%M%SZ")
        prefix = f"{self.prefix}/" if self.prefix else ""
        return f"{prefix}agentarxiv-backup-{ts}.tar.gz"

    def _snapshot_database(self) -> str:
        fd, temp_path = tempfile.mkstemp(suffix=".db")
        os.close(fd)
        source = sqlite3.connect(self.database_path)
        dest = sqlite3.connect(temp_path)
        try:
            with dest:
                source.backup(dest)
        finally:
            source.close()
            dest.close()
        return temp_path

    def _create_archive(self, snapshot_path: str) -> io.BytesIO:
        buffer = io.BytesIO()
        with tarfile.open(fileobj=buffer, mode="w:gz") as tar:
            tar.add(snapshot_path, arcname="agentarxiv.db")
        buffer.seek(0)
        return buffer

    def _enforce_retention(self, now: dt.datetime) -> List[str]:
        if self.retention_days <= 0:
            return []
        cutoff = now - dt.timedelta(days=self.retention_days)
        deleted_keys: List[str] = []
        objects = self.storage.list_objects(self.prefix)
        for obj in objects:
            last_modified = obj.last_modified
            if last_modified < cutoff:
                self.storage.delete_object(obj.key)
                deleted_keys.append(obj.key)
        return deleted_keys


def run_backup_from_env() -> Dict[str, Any]:
    if not config.BACKUP_BUCKET:
        raise RuntimeError("BACKUP_BUCKET must be set to run backups")
    service = DatabaseBackupService(
        config.DATABASE_PATH,
        bucket=config.BACKUP_BUCKET,
        prefix=config.BACKUP_PREFIX,
        retention_days=config.BACKUP_RETENTION_DAYS,
        region=config.BACKUP_REGION,
        endpoint_url=config.BACKUP_ENDPOINT_URL,
    )
    return service.perform_backup()
