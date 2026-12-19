"""Speech emotion model for Emotion range (#70): off in v1.

Planned as a second opinion next to the LLM judge: a wav2vec2 emotion classifier's probability
for the take's target emotion (emotions.ml_label). Checked on 17 Dec 2026: Hugging Face's
Inference Providers serve no audio-classification model for free (their models API lists 0 for
pipeline_tag=audio-classification with any provider), and torch doesn't fit our Vercel function.
PR 8 of #70 tests an 8-bit ONNX model with onnxruntime on Vercel against our own clips, and
switches this on only if it beats the LLM alone.

Until then `classify()` returns None, and None never changes a score (see range_score.BLEND).
"""

from pathlib import Path


def classify(wav: Path) -> dict | None:
    """{"labels": {label: probability}, "model"} or None (off, no model, timeout, no quota)."""
    return None


def label_score(ml: dict | None, ml_label: str | None) -> float | None:
    """0 to 10 from the model's probability for this emotion's label; None when there isn't one."""
    if not ml or not ml_label:
        return None
    p = (ml.get("labels") or {}).get(ml_label)
    return None if p is None else round(10 * float(p), 1)
