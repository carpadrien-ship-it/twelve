"""
Object storage. Uses Cloudflare R2 / S3 when configured, otherwise local disk.
Same interface either way. Encryption at rest is provided by R2 natively; TLS in
transit by the endpoint.
"""
from __future__ import annotations

import os
from pathlib import Path

from app.core.config import get_settings

_settings = get_settings()


class Storage:
    def put(self, key: str, data: bytes) -> str: ...
    def get(self, key: str) -> bytes: ...
    def delete_prefix(self, prefix: str) -> None: ...


class LocalStorage(Storage):
    def __init__(self, root: str):
        self.root = Path(root)
        self.root.mkdir(parents=True, exist_ok=True)

    def _p(self, key: str) -> Path:
        p = self.root / key
        p.parent.mkdir(parents=True, exist_ok=True)
        return p

    def put(self, key: str, data: bytes) -> str:
        self._p(key).write_bytes(data)
        return key

    def get(self, key: str) -> bytes:
        return self._p(key).read_bytes()

    def delete_prefix(self, prefix: str) -> None:
        base = self.root / prefix
        if base.exists():
            for f in base.rglob("*"):
                if f.is_file():
                    f.unlink()


class R2Storage(Storage):
    def __init__(self):
        import boto3  # imported lazily; only needed in prod
        self.bucket = _settings.r2_bucket
        self.client = boto3.client(
            "s3",
            endpoint_url=_settings.r2_endpoint,
            aws_access_key_id=_settings.r2_access_key,
            aws_secret_access_key=_settings.r2_secret_key,
        )

    def put(self, key: str, data: bytes) -> str:
        self.client.put_object(Bucket=self.bucket, Key=key, Body=data)
        return key

    def get(self, key: str) -> bytes:
        return self.client.get_object(Bucket=self.bucket, Key=key)["Body"].read()

    def delete_prefix(self, prefix: str) -> None:
        resp = self.client.list_objects_v2(Bucket=self.bucket, Prefix=prefix)
        for obj in resp.get("Contents", []):
            self.client.delete_object(Bucket=self.bucket, Key=obj["Key"])


def get_storage() -> Storage:
    if _settings.r2_endpoint and _settings.r2_access_key:
        return R2Storage()
    return LocalStorage(_settings.local_storage_dir)
