import ipaddress
from pathlib import Path
from typing import Literal
from urllib.parse import urlsplit

from pydantic import Field, field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_prefix="DOWNLY_", extra="ignore")
    environment: Literal["development", "test", "production"] = "development"
    # JSON array; CORS is unnecessary with the included same-origin deployment.
    cors_origins: list[str] = []
    trusted_proxy_cidrs: list[str] = []
    authorized_catalog_path: str | None = None
    authorized_media_hosts: list[str] = []

    @field_validator("authorized_media_hosts")
    @classmethod
    def media_hosts(cls, values):
        import re

        for value in values:
            if (
                not re.fullmatch(
                    r"(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z](?:[a-z0-9-]{0,61}[a-z0-9])?",
                    value,
                )
                or "." not in value
            ):
                raise ValueError(
                    "Authorized media hosts must be exact lowercase DNS names, not URLs or wildcards"
                )
        return values

    @model_validator(mode="after")
    def production_catalog_path(self):
        if (
            self.environment == "production"
            and self.authorized_catalog_path
            and not Path(self.authorized_catalog_path).is_absolute()
        ):
            raise ValueError("Production catalog paths must be absolute")
        return self

    max_concurrent_requests: int = Field(32, ge=1, le=128)

    @field_validator("cors_origins")
    @classmethod
    def validate_origins(cls, values):
        for value in values:
            parts = urlsplit(value)
            _ = parts.port
            if (
                parts.scheme not in ("http", "https")
                or not parts.hostname
                or parts.username is not None
                or parts.password is not None
                or parts.path
                or parts.query
                or parts.fragment
                or "*" in value
            ):
                raise ValueError(
                    "CORS entries must be explicit HTTP(S) origins without paths or credentials"
                )
        return values

    @field_validator("trusted_proxy_cidrs")
    @classmethod
    def proxy_cidrs(cls, values):
        for value in values:
            if ipaddress.ip_network(value, strict=True).prefixlen == 0:
                raise ValueError("Universal proxy trust ranges are forbidden")
        return values

    analysis_timeout_seconds: int = Field(45, ge=5, le=120)
    socket_timeout_seconds: int = Field(10, ge=2, le=30)
    download_timeout_seconds: int = Field(120, ge=10, le=600)
    max_file_bytes: int = Field(100 * 1024 * 1024, ge=1024, le=1024**3)
    max_duration_seconds: int = Field(1800, ge=1, le=7200)
    max_metadata_bytes: int = Field(16 * 1024 * 1024, ge=1024, le=64 * 1024 * 1024)
    max_concurrent_analyses: int = Field(2, ge=1, le=8)
    max_concurrent_downloads: int = Field(3, ge=1, le=16)
    max_jobs: int = Field(200, ge=1, le=5000)
    job_ttl_seconds: int = Field(600, ge=60, le=1800)
    rate_requests_per_minute: int = Field(120, ge=1, le=1000)
    rate_analyses_per_minute: int = Field(5, ge=1, le=100)
    rate_downloads_per_minute: int = Field(10, ge=1, le=100)
    serve_frontend: bool = False
