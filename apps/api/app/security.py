import base64
import hashlib
import hmac
import ipaddress
import json
import os
import secrets
import socket
import time
from dataclasses import dataclass
from urllib.parse import urlparse

from fastapi import HTTPException, Request, status

from .config import get_settings


def hash_password(password: str) -> str:
    salt = os.urandom(16)
    key = hashlib.scrypt(password.encode(), salt=salt, n=2**14, r=8, p=1, dklen=32)
    return f"scrypt$16384$8$1${base64.urlsafe_b64encode(salt).decode()}${base64.urlsafe_b64encode(key).decode()}"


def verify_password(password: str, encoded: str) -> bool:
    try:
        _, n, r, p, salt_text, key_text = encoded.split("$")
        salt = base64.urlsafe_b64decode(salt_text)
        expected = base64.urlsafe_b64decode(key_text)
        actual = hashlib.scrypt(password.encode(), salt=salt, n=int(n), r=int(r), p=int(p), dklen=32)
        return hmac.compare_digest(actual, expected)
    except (ValueError, TypeError):
        return False


def create_session(user_id: str, ttl_seconds: int = 60 * 60 * 12) -> str:
    payload = {"sub": user_id, "exp": int(time.time()) + ttl_seconds, "nonce": secrets.token_hex(8)}
    raw = base64.urlsafe_b64encode(json.dumps(payload, separators=(",", ":")).encode()).decode().rstrip("=")
    signature = hmac.new(get_settings().session_secret.encode(), raw.encode(), hashlib.sha256).hexdigest()
    return f"{raw}.{signature}"


def read_session(token: str | None) -> str | None:
    if not token or "." not in token:
        return None
    raw, signature = token.rsplit(".", 1)
    expected = hmac.new(get_settings().session_secret.encode(), raw.encode(), hashlib.sha256).hexdigest()
    if not hmac.compare_digest(signature, expected):
        return None
    try:
        payload = json.loads(base64.urlsafe_b64decode(raw + "=" * (-len(raw) % 4)))
        return payload["sub"] if payload["exp"] >= time.time() else None
    except (ValueError, KeyError, TypeError):
        return None


def validate_public_url(url: str) -> str:
    parsed = urlparse(url)
    if parsed.scheme not in {"http", "https"} or not parsed.hostname:
        raise HTTPException(422, "Only public HTTP(S) URLs are accepted")
    try:
        addresses = {item[4][0] for item in socket.getaddrinfo(parsed.hostname, None)}
    except socket.gaierror as exc:
        raise HTTPException(422, "Source hostname could not be resolved") from exc
    for address in addresses:
        ip = ipaddress.ip_address(address)
        if ip.is_private or ip.is_loopback or ip.is_link_local or ip.is_reserved or ip.is_multicast:
            raise HTTPException(422, "Source URL resolves to a blocked network")
    return url


ROLE_ORDER = {"viewer": 0, "reviewer": 1, "investigator": 2, "administrator": 3, "owner": 4}


def require_role(actual: str, required: str) -> None:
    if ROLE_ORDER.get(actual, -1) < ROLE_ORDER[required]:
        raise HTTPException(status.HTTP_403_FORBIDDEN, f"The {required} role is required")


@dataclass
class RateBucket:
    started: float
    count: int


class RateLimiter:
    def __init__(self, limit: int = 240, window: int = 60):
        self.limit = limit
        self.window = window
        self.buckets: dict[str, RateBucket] = {}

    def check(self, request: Request) -> None:
        key = request.client.host if request.client else "unknown"
        now = time.time()
        bucket = self.buckets.get(key)
        if not bucket or now - bucket.started >= self.window:
            self.buckets[key] = RateBucket(now, 1)
        elif bucket.count >= self.limit:
            raise HTTPException(429, "Request limit exceeded")
        else:
            bucket.count += 1
