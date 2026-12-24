# Mic Drop analysis service

FastAPI service for [Mic Drop](https://github.com/pradi-labs/mic-drop), deployed as its own Vercel project (Python functions, root directory `analysis/`). Its production URL is public, so every call needs `ANALYSIS_TOKEN`.

- `GET /health`: version check.
- `POST /analyze {recording_id}`: download the temporary upload, convert to 16 kHz mono WAV, measure the duration, save it, delete the upload.
- `POST /reminders/send`: send the practice reminders that are due. The database calls it every 5 minutes when someone is (`docs/setup.md`).

Environment variables: `ANALYSIS_TOKEN`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `VAPID_PRIVATE_KEY` (reminders). ffmpeg comes from the `imageio-ffmpeg` package (Vercel has no system ffmpeg). See `docs/plan.md` section 1.3.

Local: `uv sync && uv run pytest`.
