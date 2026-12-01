"""Security, rate limiting, upload validation, and safe-remediation helpers."""
from __future__ import annotations

import os
import re
import secrets
import threading
import time
from collections import deque
from typing import Deque, Dict, List, Optional, Tuple

from fastapi import Header, HTTPException, UploadFile
from app.config import settings


class SlidingWindowRateLimiter:
    """Thread-safe in-memory sliding-window rate limiter keyed by client IP."""

    def __init__(self, max_requests: int = 120, window_seconds: int = 60):
        self.max_requests = max_requests
        self.window_seconds = window_seconds
        self._hits: Dict[str, Deque[float]] = {}
        self._lock = threading.Lock()

    def allow_request(self, client_key: str) -> Tuple[bool, int, int]:
        """Return (allowed, remaining, retry_after_seconds)."""
        now = time.monotonic()
        cutoff = now - self.window_seconds

        with self._lock:
            if len(self._hits) > 2000:
                stale_keys = [k for k, dq in self._hits.items() if not dq or dq[-1] <= cutoff]
                for k in stale_keys:
                    del self._hits[k]
            q = self._hits.setdefault(client_key, deque())
            while q and q[0] <= cutoff:
                q.popleft()

            if len(q) >= self.max_requests:
                retry_after = max(1, int(self.window_seconds - (now - q[0])) + 1)
                return False, 0, retry_after

            q.append(now)
            remaining = max(0, self.max_requests - len(q))
            return True, remaining, 0

    def reset(self) -> None:
        with self._lock:
            self._hits.clear()


rate_limiter = SlidingWindowRateLimiter(
    max_requests=settings.rate_limit_requests_per_minute,
    window_seconds=60,
)


def sanitize_filename(filename: Optional[str]) -> str:
    """Strip directory components and unsafe characters from uploaded filenames."""
    base = os.path.basename(filename or "uploaded_log.log")
    cleaned = re.sub(r"[^A-Za-z0-9._-]", "_", base)
    return cleaned or "uploaded_log.log"


async def read_upload_with_limit(file: UploadFile, max_bytes: int) -> bytes:
    """Stream-read an uploaded file in 64KB chunks, aborting early if max_bytes is exceeded."""
    chunk_size = 64 * 1024
    chunks: List[bytes] = []
    total = 0

    while True:
        chunk = await file.read(chunk_size)
        if not chunk:
            break
        total += len(chunk)
        if total > max_bytes:
            raise HTTPException(
                status_code=413,
                detail=f"File exceeds maximum upload size of {max_bytes // (1024 * 1024)}MB.",
            )
        chunks.append(chunk)

    payload = b"".join(chunks)
    if b"\x00" in payload:
        raise HTTPException(
            status_code=400,
            detail="Binary content (null bytes) is not permitted in text log uploads.",
        )
    return payload


def verify_admin_access(x_api_key: Optional[str] = Header(default=None, alias="X-API-Key")) -> None:
    """Require X-API-Key on administrative endpoints (fail-closed in production)."""
    expected = settings.admin_api_key
    if not expected:
        if settings.app_env == "production":
            raise HTTPException(
                status_code=503,
                detail="Administrative endpoint disabled: ADMIN_API_KEY is not configured.",
            )
        return
    if not x_api_key or not secrets.compare_digest(x_api_key, expected):
        raise HTTPException(status_code=401, detail="Invalid or missing X-API-Key for administrative action.")


DANGEROUS_COMMAND_PATTERNS = [
    re.compile(r"\brm\s+-rf\b", re.IGNORECASE),
    re.compile(r"\bdrop\s+(?:table|database)\b", re.IGNORECASE),
    re.compile(r"\bmkfs\b", re.IGNORECASE),
    re.compile(r"\bdd\s+if=", re.IGNORECASE),
    re.compile(r"\bchmod\s+777\b", re.IGNORECASE),
    re.compile(r":\(\)\s*\{\s*:\|:\s*&\s*\}\s*;", re.IGNORECASE),
]


def sanitize_remediation_items(items: List[str]) -> Tuple[List[str], bool]:
    """Flag any potentially destructive command strings in proposed action items."""
    flagged = False
    safe_items: List[str] = []
    for item in items:
        if any(p.search(item) for p in DANGEROUS_COMMAND_PATTERNS):
            flagged = True
            safe_items.append(f"[SAFETY REVIEW REQUIRED - DO NOT AUTO-RUN] {item}")
        else:
            safe_items.append(item)
    return safe_items, flagged
