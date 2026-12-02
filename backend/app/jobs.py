import asyncio
import secrets
import time
from dataclasses import dataclass, field

from .config import Settings
from .errors import ApiError
from .extractor import eligible_formats, extract


@dataclass
class Job:
    id: str
    url: str
    platform: str
    expires: float
    status: str = "queued"
    error: dict | None = None
    result: dict | None = None
    formats: list[dict] = field(default_factory=list)
    task: asyncio.Task | None = None


class Jobs:
    """Bounded, short-lived single-process store. IDs are bearer capabilities, not sequence IDs."""

    def __init__(self, settings: Settings):
        self.settings = settings
        self.items: dict[str, Job] = {}
        self.downloads = 0

    def purge(self):
        now = time.monotonic()
        for job in list(self.items.values()):
            if job.expires <= now:
                if job.task and not job.task.done():
                    job.task.cancel()
                self.items.pop(job.id, None)

    def get(self, job_id: str) -> Job:
        self.purge()
        job = self.items.get(job_id)
        if job is None:
            raise ApiError("job_not_found", 404)
        return job

    def create(self, url: str, platform: str) -> Job:
        self.purge()
        active = sum(job.status in ("queued", "processing") for job in self.items.values())
        if (
            active >= self.settings.max_concurrent_analyses
            or len(self.items) >= self.settings.max_jobs
        ):
            raise ApiError("server_busy", 503)
        job = Job(
            secrets.token_urlsafe(32),
            url,
            platform,
            time.monotonic() + self.settings.job_ttl_seconds,
        )
        self.items[job.id] = job
        job.task = asyncio.create_task(self.run(job))
        return job

    async def run(self, job: Job):
        job.status = "processing"
        try:
            # Includes DNS checks/format filtering, not just the subprocess timeout.
            async with asyncio.timeout(self.settings.analysis_timeout_seconds + 5):
                info = await extract(job.url, self.settings)
                job.formats = await eligible_formats(info, self.settings)
            job.result = {
                "platform": job.platform,
                "sourceUrl": job.url,
                "title": str(info.get("title") or "Video")[:300],
                "durationSeconds": info["duration"],
            }
            job.status = "succeeded"
        except TimeoutError:
            job.error = ApiError("processing_timeout", 504).payload()
            job.status = "failed"
        except ApiError as exc:
            job.error = exc.payload()
            job.status = "failed"
        except asyncio.CancelledError:
            raise
        except Exception:
            job.error = ApiError("temporary_error", 503).payload()
            job.status = "failed"

    def options(self, job: Job) -> list[dict]:
        if job.status == "failed":
            raise ApiError(job.error["code"], 422)
        if job.status != "succeeded":
            raise ApiError("job_not_ready", 409)
        return [
            {
                **{k: v for k, v in fmt.items() if k not in ("upstream_url", "user_agent")},
                "url": f"/api/download/{job.id}/{fmt['id']}",
            }
            for fmt in job.formats
        ]

    async def close(self):
        tasks = [job.task for job in self.items.values() if job.task and not job.task.done()]
        for task in tasks:
            task.cancel()
        await asyncio.gather(*tasks, return_exceptions=True)
        self.items.clear()
