"""Audio conversion: whatever the browser recorded (mp4/aac, webm/opus) to 16 kHz mono WAV."""

import shutil
import subprocess
import wave
from functools import cache
from pathlib import Path

SAMPLE_RATE = 16_000


class AudioError(Exception):
    """The file isn't audio we can read."""


@cache
def ffmpeg_path() -> str:
    """The system ffmpeg if there is one (laptops), else the copy bundled by imageio-ffmpeg
    (Vercel functions have no system ffmpeg)."""
    found = shutil.which("ffmpeg")
    if found:
        return found
    import imageio_ffmpeg

    return imageio_ffmpeg.get_ffmpeg_exe()


def to_wav(src: Path, dst: Path) -> None:
    """Convert any recording to 16 kHz mono 16-bit WAV (what Whisper and Praat want)."""
    cmd = [
        ffmpeg_path(), "-nostdin", "-hide_banner", "-loglevel", "error", "-y",
        "-i", str(src),
        "-vn", "-ac", "1", "-ar", str(SAMPLE_RATE), "-sample_fmt", "s16",
        str(dst),
    ]  # fmt: skip
    try:
        done = subprocess.run(cmd, check=False, capture_output=True, text=True, timeout=120)
    except subprocess.TimeoutExpired as e:
        raise AudioError("converting the audio took too long") from e
    if done.returncode != 0 or not dst.exists():
        raise AudioError(f"couldn't read the audio: {done.stderr.strip()[:200]}")


def wav_duration(path: Path) -> float:
    """Exact length of a WAV in seconds, from its frame count."""
    with wave.open(str(path), "rb") as w:
        return w.getnframes() / w.getframerate()
