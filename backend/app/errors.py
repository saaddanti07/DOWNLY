from dataclasses import dataclass

STATUS_CODES = {
    "authorization_expired": 403,
    "server_error": 500,
    "unsupported_url": 422,
    "integration_unavailable": 503,
    "operation_not_supported": 422,
    "permission_required": 403,
    "content_unavailable": 404,
    "invalid_url": 422,
    "unsupported_platform": 422,
    "unsafe_url": 422,
    "restricted_content": 403,
    "unauthorized_download": 403,
    "no_formats": 422,
    "file_too_large": 413,
    "processing_failed": 502,
    "processing_timeout": 504,
    "temporary_error": 503,
    "rate_limited": 429,
    "server_busy": 503,
    "job_not_found": 404,
    "job_not_ready": 409,
    "format_not_found": 404,
    "source_expired": 502,
    "invalid_request": 422,
    "download_in_progress": 409,
    "not_found": 404,
    "method_not_allowed": 405,
}

MESSAGES = {
    "authorization_expired": "The original-file download authorization has expired. Ask the operator or creator to renew it, or use official tools.",
    "server_error": "The server could not complete this request. Please try again later.",
    "unsupported_url": "This platform URL format is not supported. Use a direct content link or the official platform.",
    "integration_unavailable": "No usable authorized-original integration is configured. DOWNLY will not extract media from platform pages. Use the official creator tools.",
    "operation_not_supported": "This link requires an unsupported platform operation. Open the official platform or submit a direct content link with an approved original-file grant.",
    "permission_required": "No current download grant exists for this content. A public URL or permission checkbox is not sufficient. Use the official account export or creator tools.",
    "content_unavailable": "The authorized original file is not currently accessible. Contact its creator or use the official platform.",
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
    "download_in_progress": "This format is already being transferred. Check your browser downloads before retrying.",
    "not_found": "The requested endpoint was not found.",
    "method_not_allowed": "This HTTP method is not allowed for this endpoint.",
    "invalid_request": "The request body or parameters are invalid.",
}


@dataclass
class ApiError(Exception):
    code: str
    status: int | None = None
    platform: str | None = None
    alternative_url: str | None = None

    def __post_init__(self):
        if self.code not in MESSAGES:
            self.code = "temporary_error"
        if self.status is None:
            self.status = STATUS_CODES[self.code]

    def payload(self) -> dict:
        result = {"code": self.code, "message": MESSAGES[self.code]}
        if self.platform and self.alternative_url:
            result.update(platform=self.platform, officialAlternativeUrl=self.alternative_url)
        return result
