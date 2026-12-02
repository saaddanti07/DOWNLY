import asyncio

import anyio
from starlette.responses import StreamingResponse


class ManagedStreamingResponse(StreamingResponse):
    """Release resources even if the client disconnects before iteration starts."""

    def __init__(self, content, *, release, deadline=None, **kwargs):
        super().__init__(content, **kwargs)
        self.release = release
        self.deadline = deadline

    async def __call__(self, scope, receive, send):
        try:
            async with asyncio.timeout_at(self.deadline):
                await super().__call__(scope, receive, send)
        finally:
            # Outer cancellation must not interrupt socket/slot cleanup.
            with anyio.CancelScope(shield=True):
                await self.release()
