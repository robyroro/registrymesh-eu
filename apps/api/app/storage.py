"""Object-storage abstraction for local development and S3-compatible production."""

from __future__ import annotations

import re
import time
from functools import lru_cache
from pathlib import Path

import boto3
from botocore.exceptions import BotoCoreError, ClientError

from .config import get_settings


def _safe_key(key: str) -> str:
    parts = [re.sub(r"[^A-Za-z0-9._-]", "_", part) for part in key.replace("\\", "/").split("/")]
    cleaned = "/".join(part for part in parts if part not in {"", ".", ".."})
    if not cleaned:
        raise ValueError("Storage key cannot be empty")
    return cleaned


class LocalObjectStorage:
    def __init__(self, root: Path):
        self.root = root.resolve()

    def ensure_ready(self) -> None:
        self.root.mkdir(parents=True, exist_ok=True)

    def put_bytes(self, key: str, content: bytes, content_type: str) -> str:
        del content_type
        path = (self.root / _safe_key(key)).resolve()
        if self.root not in path.parents:
            raise ValueError("Storage key escapes configured root")
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(content)
        return str(path)

    def read_bytes(self, location: str) -> bytes:
        path = Path(location).resolve()
        if self.root not in path.parents or not path.is_file():
            raise FileNotFoundError(location)
        return path.read_bytes()

    def exists(self, location: str) -> bool:
        path = Path(location).resolve()
        return self.root in path.parents and path.is_file()

    @staticmethod
    def filename(location: str) -> str:
        return Path(location).name


class S3ObjectStorage:
    def __init__(self, endpoint: str, bucket: str, access_key: str, secret_key: str, region: str):
        self.bucket = bucket
        self.client = boto3.client(
            "s3",
            endpoint_url=endpoint,
            aws_access_key_id=access_key,
            aws_secret_access_key=secret_key,
            region_name=region,
        )

    def ensure_ready(self) -> None:
        for attempt in range(30):
            try:
                self.client.head_bucket(Bucket=self.bucket)
                return
            except ClientError as exc:
                status = exc.response.get("ResponseMetadata", {}).get("HTTPStatusCode")
                if status not in {400, 404}:
                    raise
                self.client.create_bucket(Bucket=self.bucket)
                return
            except BotoCoreError:
                if attempt == 29:
                    raise
                time.sleep(1)

    def put_bytes(self, key: str, content: bytes, content_type: str) -> str:
        safe_key = _safe_key(key)
        self.client.put_object(Bucket=self.bucket, Key=safe_key, Body=content, ContentType=content_type)
        return f"s3://{self.bucket}/{safe_key}"

    def _key(self, location: str) -> str:
        prefix = f"s3://{self.bucket}/"
        if not location.startswith(prefix):
            raise FileNotFoundError(location)
        return _safe_key(location.removeprefix(prefix))

    def read_bytes(self, location: str) -> bytes:
        response = self.client.get_object(Bucket=self.bucket, Key=self._key(location))
        return response["Body"].read()

    def exists(self, location: str) -> bool:
        try:
            self.client.head_object(Bucket=self.bucket, Key=self._key(location))
            return True
        except (ClientError, FileNotFoundError):
            return False

    def filename(self, location: str) -> str:
        return Path(self._key(location)).name


@lru_cache
def get_object_storage() -> LocalObjectStorage | S3ObjectStorage:
    settings = get_settings()
    if settings.storage_backend.casefold() == "s3":
        return S3ObjectStorage(
            settings.s3_endpoint,
            settings.s3_bucket,
            settings.s3_access_key,
            settings.s3_secret_key,
            settings.s3_region,
        )
    if settings.storage_backend.casefold() != "local":
        raise ValueError("STORAGE_BACKEND must be 'local' or 's3'")
    return LocalObjectStorage(settings.storage_path)
