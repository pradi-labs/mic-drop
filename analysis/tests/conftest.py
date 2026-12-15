import pytest


@pytest.fixture(autouse=True)
def no_live_groq(monkeypatch):
    """Tests never call Groq: without a key, transcription fails and Tonality is skipped."""
    monkeypatch.delenv("GROQ_API_KEY", raising=False)
