import anyio
from starlette.responses import StreamingResponse


class ManagedStreamingResponse(StreamingResponse):
    """Release resources even if the client disconnects before iteration starts."""

    def __init__(self, content, *, release, **kwargs):
        super().__init__(content, **kwargs)
        self.release = release

    async def __call__(self, scope, receive, send):
        try:
            await super().__call__(scope, receive, send)
        finally:
            # Outer cancellation must not interrupt socket/slot cleanup.
            with anyio.CancelScope(shield=True):
                await self.release()
