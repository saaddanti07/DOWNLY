"""Bound admission to native DNS work, including work that outlives an async timeout.

getaddrinfo cannot be interrupted portably. Its lease remains occupied until the
OS call really exits; request cancellation cannot create an unbounded thread queue.
"""

import asyncio
from concurrent.futures import ThreadPoolExecutor

from .errors import ApiError
from .security import check_public_url


class PublicResolver:
    def __init__(self):
        self.executor = ThreadPoolExecutor(max_workers=4, thread_name_prefix="downly-dns")
        self.pending = set()
        self.closing = False

    async def check(self, url: str, timeout: float) -> str:
        if self.closing or len(self.pending) >= 4:
            raise ApiError("server_busy")
        loop = asyncio.get_running_loop()
        future = self.executor.submit(check_public_url, url)
        self.pending.add(future)

        def finished(done):
            try:
                loop.call_soon_threadsafe(self.pending.discard, done)
            except RuntimeError:
                pass  # Loop already closed during process shutdown.

        future.add_done_callback(finished)
        wrapped = asyncio.wrap_future(future)
        # Observe late errors even when the requesting coroutine has been cancelled.
        wrapped.add_done_callback(lambda done: done.exception() if not done.cancelled() else None)
        try:
            return await asyncio.wait_for(asyncio.shield(wrapped), timeout)
        except TimeoutError:
            raise ApiError("temporary_error") from None

    def close(self):
        self.closing = True
        self.executor.shutdown(wait=False, cancel_futures=True)
