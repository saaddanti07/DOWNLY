"""Explicitly authorized, operator-provisioned creator-original integration.

No client-supplied grants or metadata. Never extracts media from platform pages.
The catalog is a trust boundary: an operator must verify rights out of band.
"""

import asyncio
import json
import os
import stat
import time
from pathlib import Path
from typing import Literal
from urllib.parse import urlsplit

import httpx
from pydantic import BaseModel, ConfigDict, Field, ValidationError, field_validator

from ..downloads import media_headers
from ..egress import GuardedProxy
from ..errors import ApiError
from ..http_client import open_public_stream, public_client
from ..security import DOMAINS, clean_url


class OriginalGrant(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True, frozen=True)
    platform: Literal["youtube", "tiktok", "instagram", "facebook"]
    source_url: str = Field(min_length=1, max_length=4096)
    media_url: str = Field(min_length=1, max_length=4096)
    title: str = Field(min_length=1, max_length=300)
    duration_seconds: float = Field(gt=0, le=7200, allow_inf_nan=False)
    container: Literal["mp4", "webm", "mov"]
    muxed_audio_video: Literal[True]
    download_permitted: Literal[True]
    audience: Literal["public"]
    rights_basis: Literal["creator_original", "licensed_original"]
    rights_reference: str = Field(min_length=1, max_length=500)
    expires_at: int = Field(gt=0)

    @field_validator("download_permitted", "muxed_audio_video", mode="before")
    @classmethod
    def actual_true(cls, value):
        if value is not True:
            raise ValueError("An explicit true attestation is required")
        return value

    @field_validator("title", "rights_reference")
    @classmethod
    def nonblank(cls, value):
        if not value.strip():
            raise ValueError("A nonblank value is required")
        return value


def unique_object(pairs):
    result = {}
    for key, value in pairs:
        if key in result:
            raise ValueError("Duplicate catalog field")
        result[key] = value
    return result


class Catalog:
    def __init__(self, settings):
        self.settings = settings

    @property
    def configured(self):
        return bool(self.settings.authorized_catalog_path and self.settings.authorized_media_hosts)

    async def load(self):
        if not self.configured:
            raise ApiError("integration_unavailable")

        def read():
            # Bound actual reads, not merely stat(), and reject malformed/oversized catalogs.
            with os.fdopen(
                os.open(
                    Path(self.settings.authorized_catalog_path),
                    os.O_RDONLY | getattr(os, "O_NONBLOCK", 0),
                ),
                "rb",
            ) as handle:
                if not stat.S_ISREG(os.fstat(handle.fileno()).st_mode):
                    raise ValueError("Catalog must be a regular file")
                content = handle.read(1024 * 1024 + 1)
            if len(content) > 1024 * 1024:
                raise ValueError()
            values = json.loads(content, object_pairs_hook=unique_object)
            if not isinstance(values, list) or len(values) > 1000:
                raise ValueError()
            return [OriginalGrant.model_validate(item) for item in values]

        try:
            return await asyncio.to_thread(read)
        except (OSError, ValueError, ValidationError):
            raise ApiError("integration_unavailable") from None

    def media_url(self, grant):
        url = clean_url(grant.media_url)
        parts = urlsplit(url)
        if parts.scheme != "https" or parts.hostname not in self.settings.authorized_media_hosts:
            raise ApiError("permission_required")
        # An original must be on approved independent hosting, not a platform page.
        if any(
            parts.hostname == d or parts.hostname.endswith("." + d)
            for domains in DOMAINS.values()
            for d in domains
        ):
            raise ApiError("permission_required")
        return url

    async def authorize(self, adapter, ref, media_url=None):
        if ref.content_id is None:
            raise adapter.error("operation_not_supported")
        try:
            grants = await self.load()
            matching = []
            for grant in grants:
                if grant.platform != adapter.platform:
                    continue
                try:
                    candidate = adapter.parse(grant.source_url)
                except ApiError:
                    raise ApiError("integration_unavailable") from None
                if candidate.content_id == ref.content_id:
                    matching.append(grant)
            # Ambiguity is a configuration error; never choose the most permissive grant.
            if len(matching) > 1:
                raise ApiError("integration_unavailable")
            if not matching:
                raise ApiError("permission_required")
            if matching[0].expires_at <= time.time():
                raise ApiError("authorization_expired")
            grant = matching[0]
            if grant.duration_seconds > self.settings.max_duration_seconds:
                raise ApiError("file_too_large")
            url = self.media_url(grant)
            if media_url is not None and media_url != url:
                raise ApiError("permission_required")
            return grant, url
        except ApiError as exc:
            raise adapter.error(exc.code) from None

    async def metadata(self, adapter, ref):
        grant, url = await self.authorize(adapter, ref)
        try:
            async with GuardedProxy(
                max_bytes=256 * 1024,
                timeout=self.settings.socket_timeout_seconds,
                socket_timeout=self.settings.socket_timeout_seconds,
            ) as proxy:
                async with public_client(
                    proxy.url, self.settings.socket_timeout_seconds, None, "DOWNLY/0.3"
                ) as client:
                    response = await open_public_stream(
                        client, "HEAD", url, allowed_hosts=self.settings.authorized_media_hosts
                    )
                    try:
                        length, _ = media_headers(
                            response, grant.container, self.settings.max_file_bytes
                        )
                    finally:
                        await response.aclose()
        except (httpx.HTTPError, OSError, TimeoutError):
            raise adapter.error("content_unavailable") from None
        except ApiError as exc:
            raise adapter.error(exc.code) from None
        # Only reviewed operator metadata plus a real upstream length. Never invented.
        return {
            "title": grant.title,
            "duration": grant.duration_seconds,
            "availability": "public",
            "formats": [
                {
                    "url": url,
                    "ext": grant.container,
                    "protocol": "https",
                    "vcodec": "original",
                    "acodec": "original",
                    "filesize": length,
                }
            ],
        }
