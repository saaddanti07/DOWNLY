from dataclasses import dataclass

MESSAGES = {
    "invalid_url": "Enter a valid HTTP or HTTPS URL without credentials or nonstandard ports.",
    "unsupported_platform": "Use a video link from TikTok, Instagram, Facebook, or YouTube.",
    "unsafe_url": "This URL or its DNS destination is not a permitted public internet address.",
    "restricted_content": "The source is private, restricted, age-gated, or requires authentication. DOWNLY will not bypass it.",
    "unauthorized_download": "Confirm you own this content or have explicit permission to download it.",
    "no_formats": "No eligible standalone, non-DRM video with audio is available within the configured size limit.",
    "file_too_large": "The media exceeds the configured file-size or duration limit.",
    "processing_failed": "The source could not be analyzed. It may be unavailable or unsupported by the extractor.",
    "processing_timeout": "Processing took too long. Try again later.",
    "temporary_error": "The upstream source or server is temporarily unavailable. Please try again later.",
    "rate_limited": "Too many requests. Please wait before trying again.",
    "server_busy": "The server is at capacity. Please try again shortly.",
    "job_not_found": "This job does not exist or has expired. Analyze the link again.",
    "job_not_ready": "This analysis has not finished yet.",
    "format_not_found": "This format is unavailable. Analyze the link again.",
    "source_expired": "The source link expired or could not be downloaded. Analyze the link again.",
    "invalid_request": "The request body or parameters are invalid.",
}


@dataclass
class ApiError(Exception):
    code: str
    status: int = 400

    def payload(self) -> dict:
        return {"code": self.code, "message": MESSAGES[self.code]}
