"""Registry: the ONLY production analysis path; no extractor fallback."""

from ..security import clean_url, detect_platform
from .catalog import Catalog
from .facebook import FacebookAdapter
from .instagram import InstagramAdapter
from .tiktok import TikTokAdapter
from .youtube import YouTubeAdapter

ADAPTERS = {
    adapter.platform: adapter
    for adapter in (TikTokAdapter(), InstagramAdapter(), FacebookAdapter(), YouTubeAdapter())
}


def recognize(url):
    url = clean_url(url)
    adapter = ADAPTERS[detect_platform(url)]
    return adapter, adapter.parse(url)


def capabilities(settings):
    return [adapter.capabilities(Catalog(settings).configured) for adapter in ADAPTERS.values()]


async def analyze(url, settings):
    adapter, ref = recognize(url)
    return await adapter.analyze(ref, settings)


async def reauthorize(url, media_url, settings):
    adapter, ref = recognize(url)
    await adapter.authorize(ref, settings, media_url)
    return settings.authorized_media_hosts
