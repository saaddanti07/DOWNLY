import ipaddress

from pydantic import Field, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_prefix="DOWNLY_", extra="ignore")
    environment: str = "development"
    # JSON array; CORS is unnecessary with the included same-origin deployment.
    cors_origins: list[str] = []
    trusted_proxy_cidrs: list[str] = []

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
