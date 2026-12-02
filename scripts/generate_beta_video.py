"""Generate and decode a synthetic, test-designated H.264/AAC original.

Requires backend/requirements-dev.txt; never imported by the production app.
No third-party footage, platform access, cookies or runtime transcoding feature.
"""

import argparse
import hashlib
import json
import subprocess
from pathlib import Path

import imageio_ffmpeg


def verify(path: Path) -> None:
    # Decode BOTH audio and video completely; a header/MIME check is not playback proof.
    subprocess.run(
        [
            imageio_ffmpeg.get_ffmpeg_exe(),
            "-nostdin",
            "-v",
            "error",
            "-xerror",
            "-i",
            str(path),
            "-map",
            "0:v:0",
            "-map",
            "0:a:0",
            "-f",
            "null",
            "-",
        ],
        check=True,
        capture_output=True,
        timeout=30,
    )


def generate(path: Path) -> dict:
    path.parent.mkdir(parents=True, exist_ok=True)
    if path.exists():
        raise FileExistsError(
            "Choose a new output file; existing files are not overwritten"
        )
    subprocess.run(
        [
            imageio_ffmpeg.get_ffmpeg_exe(),
            "-nostdin",
            "-v",
            "error",
            "-n",
            "-f",
            "lavfi",
            "-i",
            "testsrc2=size=160x90:rate=12",
            "-f",
            "lavfi",
            "-i",
            "sine=frequency=440:sample_rate=44100",
            "-t",
            "1",
            "-c:v",
            "libx264",
            "-threads",
            "1",
            "-pix_fmt",
            "yuv420p",
            "-c:a",
            "aac",
            "-movflags",
            "+faststart",
            str(path),
        ],
        check=True,
        capture_output=True,
        timeout=30,
    )
    verify(path)
    return {
        "title": "DOWNLY synthetic beta test pattern",
        "durationSeconds": 1.0,
        "sizeBytes": path.stat().st_size,
        "sha256": hashlib.sha256(path.read_bytes()).hexdigest(),
        "rights": "Generated synthetic test pattern/tone; explicitly designated for DOWNLY testing, no third-party footage",
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    print(json.dumps(generate(args.output), indent=2))
