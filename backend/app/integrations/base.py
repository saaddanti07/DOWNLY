"""Platform contracts. Recognition never implies access or download permission."""

import re
from dataclasses import dataclass
from urllib.parse import parse_qs, urlsplit

from ..errors import ApiError
from ..security import clean_url


@dataclass(frozen=True)
class ContentRef:
    platform: str
    content_id: str | None
    url: str


class PlatformAdapter:
    platform: str
    hosts: tuple[str, ...]
    official_url: str
    documentation_url: str
    url_formats: tuple[str, ...]

    def parse(self, url: str) -> ContentRef:
        raise NotImplementedError

    def parts(self, url):
        url = clean_url(url)
        parts = urlsplit(url)
        # Exact known hosts only; no arbitrary platform subdomain routing.
        if parts.hostname not in self.hosts:
            raise self.error("unsupported_url")
        return url, parts, parse_qs(parts.query, keep_blank_values=True)

    def ref(self, url, content_id):
        return ContentRef(self.platform, content_id, url)

    def error(self, code):
        return ApiError(code, platform=self.platform, alternative_url=self.official_url)

    async def analyze(self, ref, settings):
        from .catalog import Catalog

        return await Catalog(settings).metadata(self, ref)

    async def authorize(self, ref, settings, media_url=None):
        from .catalog import Catalog

        return await Catalog(settings).authorize(self, ref, media_url)

    def capabilities(self, configured: bool):
        return {
            "platform": self.platform,
            "recognizedUrlFormats": self.url_formats,
            "officialApiConfigured": False,
            "publicPlatformDownload": False,
            "authorizedOriginalIntegrationConfigured": configured,
            "authorizedOriginalDownload": "per_grant" if configured else "unavailable",
            "metadata": "authorized_catalog_only" if configured else "unavailable",
            "configurationStatus": "configured_not_verified" if configured else "not_configured",
            "access": "checked_per_request",
            "permission": "operator_verified_grant_required",
            "officialAlternativeUrl": self.official_url,
            "integrationDocumentationUrl": self.documentation_url,
        }


def single(query, key):
    values = query.get(key, [])
    return values[0] if len(values) == 1 else ""


def match(pattern, value):
    return re.fullmatch(pattern, value)
