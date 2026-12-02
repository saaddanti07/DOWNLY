import asyncio
import secrets
import time
from dataclasses import dataclass, field

from .config import Settings
from .errors import ApiError
from .extractor import eligible_formats
from .integrations import analyze


@dataclass
class Job:
    id: str
    url: str
    platform: str
    expires: float
    status: str = "queued"
    error: dict | None = None
    error_status: int = 502
    result: dict | None = None
    formats: list[dict] = field(default_factory=list)
    task: asyncio.Task | None = None


class Jobs:
    """Bounded, short-lived single-process store. IDs are bearer capabilities, not sequence IDs."""

    def __init__(self, settings: Settings, resolver=None):
        self.settings = settings
        self.resolver = resolver
        self.items: dict[str, Job] = {}
        self.downloads = 0
        self.tasks: set[asyncio.Task] = set()
        self.transfers: dict[tuple[str, str], asyncio.Task] = {}
        self.closing = False

    def purge(self):
        now = time.monotonic()
        for job in list(self.items.values()):
            if job.expires <= now:
                if job.task and not job.task.done() and not job.task.cancelling():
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
        active = sum(not task.done() for task in self.tasks)
        if (
            self.closing
            or active >= self.settings.max_concurrent_analyses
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
        self.tasks.add(job.task)
        job.task.add_done_callback(self.tasks.discard)
        return job

    async def run(self, job: Job):
        job.status = "processing"
        try:
            # Includes DNS checks/format filtering, not just the subprocess timeout.
            async with asyncio.timeout(self.settings.analysis_timeout_seconds + 5):
                info = await analyze(job.url, self.settings)
                job.formats = await eligible_formats(info, self.settings, self.resolver)
            job.result = {
                "platform": job.platform,
                "sourceUrl": job.url,
                "title": info["title"],
                "durationSeconds": info["duration"],
            }
            job.status = "succeeded"
        except TimeoutError:
            job.error = ApiError("processing_timeout").payload()
            job.error_status = 504
            job.status = "failed"
        except ApiError as exc:
            job.error = exc.payload()
            job.error_status = exc.status
            job.status = "failed"
        except asyncio.CancelledError:
            job.status = "cancelled"
            job.result = None
            job.formats.clear()
            raise
        except Exception:
            job.error = ApiError("temporary_error", 503).payload()
            job.error_status = 503
            job.status = "failed"

    def options(self, job: Job) -> list[dict]:
        if job.status == "failed":
            raise ApiError(
                job.error["code"],
                job.error_status,
                platform=job.error.get("platform"),
                alternative_url=job.error.get("officialAlternativeUrl"),
            )
        if job.status != "succeeded":
            raise ApiError("job_not_ready", 409)
        return [
            {
                **{k: fmt[k] for k in ("id", "container", "quality", "sizeBytes", "label")},
                "url": f"/api/download/{job.id}/{fmt['id']}",
            }
            for fmt in job.formats
        ]

    def acquire_download(self, job_id: str, format_id: str):
        key = (job_id, format_id)
        if key in self.transfers:
            raise ApiError("download_in_progress")
        if self.closing or self.downloads >= self.settings.max_concurrent_downloads:
            raise ApiError("server_busy")
        self.transfers[key] = asyncio.current_task()
        self.downloads += 1

    def release_download(self, job_id: str, format_id: str):
        if self.transfers.pop((job_id, format_id), None) is not None:
            self.downloads -= 1

    async def close(self):
        self.closing = True
        tasks = list(self.tasks | set(self.transfers.values()))
        tasks = [task for task in tasks if task is not asyncio.current_task() and not task.done()]
        for task in tasks:
            if not task.cancelling():
                task.cancel()
        await asyncio.gather(*tasks, return_exceptions=True)
        self.items.clear()
        self.tasks.clear()
