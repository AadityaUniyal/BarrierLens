"""
BarrierLens Core Configuration & Credential Manager
"""

import ipaddress
import os
import socket
from pathlib import Path
from typing import Dict, Any, Optional
from urllib.parse import urlsplit

# Automatically resolve root .env.local and .env
root_dir = Path(__file__).resolve().parent.parent.parent
for env_name in [".env.local", ".env"]:
    env_path = root_dir / env_name
    if env_path.exists():
        with open(env_path, encoding="utf-8") as f:
            for line in f:
                line = line.strip()
                if line and not line.startswith("#") and "=" in line:
                    k, v = line.split("=", 1)
                    k_clean = k.strip()
                    v_clean = v.strip().strip("'\"")
                    os.environ.setdefault(k_clean, v_clean)

class CoreConfig:
    # AWS Bedrock
    AWS_ACCESS_KEY_ID: Optional[str] = os.environ.get("AWS_ACCESS_KEY_ID")
    AWS_SECRET_ACCESS_KEY: Optional[str] = os.environ.get("AWS_SECRET_ACCESS_KEY")
    BEDROCK_REGION: str = os.environ.get("BEDROCK_REGION", "us-east-1")
    MODEL_PLANNING: str = "amazon.nova-pro-v1:0"
    MODEL_ROUTINE: str = "amazon.nova-micro-v1:0"

    # PostgreSQL (Prefer DIRECT_URL for psycopg2 compatibility, stripping ?pgbouncer=true)
    _raw_db_url: Optional[str] = os.environ.get("DIRECT_URL") or os.environ.get("DATABASE_URL")
    DATABASE_URL: Optional[str] = _raw_db_url.split("?")[0] + "?sslmode=require" if _raw_db_url else None

    # API Server
    HOST: str = os.environ.get("HOST", "127.0.0.1")
    PORT: int = int(os.environ.get("PORT", "8000"))

    @classmethod
    def is_aws_configured(cls) -> bool:
        return bool(cls.AWS_ACCESS_KEY_ID and cls.AWS_SECRET_ACCESS_KEY)

    @classmethod
    def is_neon_configured(cls) -> bool:
        return bool(cls.DATABASE_URL)


_BLOCKED_HOSTS = {"localhost", "metadata.google.internal"}
_MAX_TARGET_URL_CHARS = 2048


def allow_private_targets() -> bool:
    """Allow private targets only when explicitly enabled outside production."""
    allow = os.getenv("ALLOW_PRIVATE_TARGETS", "").strip().lower() == "true"
    node_env = os.getenv("NODE_ENV", "").strip().lower()
    env_name = os.getenv("ENVIRONMENT", "").strip().lower()
    return allow and node_env != "production" and env_name != "production"


def _is_disallowed_ip(address: str) -> bool:
    clean_addr = address.split("%", 1)[0]
    ip = ipaddress.ip_address(clean_addr)
    if isinstance(ip, ipaddress.IPv6Address) and ip.ipv4_mapped is not None:
        ip = ip.ipv4_mapped
    return (
        ip.is_private
        or ip.is_loopback
        or ip.is_link_local
        or ip.is_multicast
        or ip.is_reserved
        or ip.is_unspecified
        or not ip.is_global
    )


def validate_target_url(raw_url: str) -> str:
    """
    Validate that a target or webhook URL is an explicit http(s) URL without credentials
    and does not target loopback, private, link-local, or cloud metadata networks
    unless ALLOW_PRIVATE_TARGETS=true in a non-production environment.
    """
    if not isinstance(raw_url, str):
        raise ValueError("Target URL must be a string")

    raw = raw_url.strip()
    if not raw:
        raise ValueError("Target URL is required")

    if raw.startswith("//") or "\\" in raw or any(ord(ch) < 32 or ord(ch) == 127 for ch in raw):
        raise ValueError("Target URL contains invalid characters")

    if len(raw) > _MAX_TARGET_URL_CHARS:
        raise ValueError("Target URL is too long")

    parsed = urlsplit(raw)
    if parsed.scheme.lower() not in ("http", "https"):
        raise ValueError("Only http and https URLs are allowed")

    if not parsed.netloc or not parsed.hostname:
        raise ValueError("Enter a valid http or https URL")

    if parsed.username is not None or parsed.password is not None:
        raise ValueError("URLs with embedded credentials are not allowed")

    hostname = parsed.hostname.strip("[]").rstrip(".").lower()
    if not hostname:
        raise ValueError("Target URL hostname is required")

    if allow_private_targets():
        return raw

    if (
        hostname in _BLOCKED_HOSTS
        or hostname.endswith(".local")
        or hostname.endswith(".internal")
        or hostname.endswith(".localhost")
    ):
        raise ValueError("Local and internal hostnames are blocked")

    try:
        ipaddress.ip_address(hostname)
        is_ip_literal = True
    except ValueError:
        is_ip_literal = False

    if is_ip_literal:
        if _is_disallowed_ip(hostname):
            raise ValueError("Private, loopback, link-local, and metadata IP addresses are blocked")
        return raw

    try:
        addr_info = socket.getaddrinfo(hostname, None)
    except socket.gaierror as exc:
        raise ValueError("Could not resolve target hostname") from exc

    for entry in addr_info:
        sockaddr = entry[4]
        if not sockaddr:
            continue
        resolved_ip = sockaddr[0]
        try:
            if _is_disallowed_ip(resolved_ip):
                raise ValueError("Target hostname resolves to a private or blocked IP address")
        except ValueError as exc:
            if "blocked" in str(exc):
                raise
            raise ValueError("Target hostname resolved to an invalid IP address") from exc

    return raw
