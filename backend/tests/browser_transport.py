"""LOCAL TEST FIXTURE ONLY. Not a platform integration, real video, or deployable API.

Provides deterministic transport bytes through the real download route. No analysis
success is fabricated. The fixture is excluded from the production Docker image.
"""

import time

import httpx
from fastapi.responses import HTMLResponse

import app.main as module
from app.config import Settings
from app.jobs import Job

CHUNK = b"DOWNLY transport fixture\n" * 2048
REPEATS = 64
JOB_ID = "t" * 43


class TransportBody(httpx.AsyncByteStream):
    def __init__(self, short):
        self.short = short

    async def __aiter__(self):
        for _ in range(1 if self.short else REPEATS):
            yield CHUNK


async def upstream(request):
    return httpx.Response(
        200,
        stream=TransportBody(request.url.path == "/short"),
        headers={"Content-Type": "video/mp4", "Content-Length": str(len(CHUNK) * REPEATS)},
    )


async def fixture_grant(*args):
    return None


# Explicit TEST-ONLY grant stand-in; never copied into the production image.
module.reauthorize = fixture_grant
# Test-only replacement of the upstream transport, not of any API response.
module.public_client = lambda *args: httpx.AsyncClient(transport=httpx.MockTransport(upstream))
app = module.create_app(Settings(_env_file=None, environment="test"))
app.state.jobs.items[JOB_ID] = Job(
    JOB_ID,
    "https://youtube.com/watch?v=fixture",
    "youtube",
    time.monotonic() + 600,
    status="succeeded",
    formats=[
        {
            "id": str(i),
            "label": "TRANSPORT FIXTURE — NOT A PLATFORM RESULT",
            "container": "mp4",
            "quality": None,
            "sizeBytes": len(CHUNK) * REPEATS,
            "upstream_url": "https://public.example.org/" + ("short" if i else "complete"),
        }
        for i in range(2)
    ],
)


@app.get("/", response_class=HTMLResponse)
async def fixture_page():
    return f"""<h1>LOCAL TRANSPORT TEST ONLY — NOT REAL MEDIA OR PLATFORM RESULTS</h1>
    <a id="complete" target="_blank" rel="noopener noreferrer" href="/api/download/{JOB_ID}/0">Complete transport fixture</a>
    <a id="short" target="_blank" rel="noopener noreferrer" href="/api/download/{JOB_ID}/1">Truncated transport fixture</a>"""


@app.get("/__test/resources")
async def resources():
    return {"downloads": app.state.jobs.downloads, "transfers": len(app.state.jobs.transfers)}
