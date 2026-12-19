# Recorder

A PWA for capturing voice notes through the day. Open it, tap once, talk, done — the note is
saved on the device immediately, uploaded when there is a network, and transcribed on your own
server.

Live: **https://recorder.apps.blueocean.monster**

## Stack (as built)

| Layer | Choice |
| --- | --- |
| App | Next.js 15 App Router, React 19, TypeScript — one container, route handlers as the API |
| PWA | `public/manifest.webmanifest` + hand-written `public/sw.js`, installable, shell cached |
| Recording | `MediaRecorder` → `audio/webm;codecs=opus` (`audio/mp4` fallback) |
| Local-first | Every note goes to **IndexedDB before any network call**, then a queue uploads it |
| Data | Postgres + `pg`, numbered SQL migrations applied at boot (same runner as `academy`) |
| Auth | Optional: one passphrase → HS256 JWT cookie (`jose`), throttled after 8 wrong tries. Unset = open app |
| Transcript | faster-whisper sidecar (`small`, CPU int8) behind `POST /transcribe`, ffmpeg-decoded |
| Search | Postgres `tsvector` (`simple` config) + `websearch_to_tsquery`, ILIKE fallback |
| Audio | Docker volume on `/data`, streamed with HTTP Range support so `<audio>` can seek |
| Deploy | Coolify: `recorder` (3000) + `recorder-whisper` (8000, internal only) |

## How a note travels

```
mic → MediaRecorder (webm/opus)
    → IndexedDB queue          (survives airplane mode and a closed tab)
    → POST /api/notes          (multipart, idempotent on the client uuid)
    → /data/audio/<id>.webm    (row written, status "uploaded")
    → whisper sidecar          (status "transcribing" → "ready" + transcript)
```

The upload is idempotent, so a retry after a half-finished request returns the existing row
instead of creating a duplicate. Transcription failures only set `status = 'failed'`; the audio
is never at risk and can be retried from the note screen.

## Endpoints

| Method | Path | Notes |
| --- | --- | --- |
| `GET` | `/api/health` | `{ok, notes, transcribe}` — also runs migrations |
| `POST` | `/api/login` | `{passphrase}` → session cookie |
| `POST` | `/api/logout` | clears the cookie |
| `GET` | `/api/notes?q=&limit=&before=` | search + pagination |
| `POST` | `/api/notes` | multipart: `id`, `recorded_at`, `duration_ms`, `audio` |
| `GET` | `/api/notes/:id` / `PATCH` / `DELETE` | read, edit transcript, delete audio+row |
| `GET` | `/api/notes/:id/audio` | streams webm, honours `Range` |
| `POST` | `/api/notes/:id/transcribe` | re-run the sidecar |

## Data model

```
note
  id           uuid pk
  recorded_at  timestamptz   -- when the user pressed record
  created_at   timestamptz   -- when the server received it
  duration_ms  int
  mime         text
  size_bytes   bigint
  audio_path   text          -- audio/<id>.webm under DATA_DIR
  transcript   text
  lang         text
  status       text          -- uploaded | transcribing | ready | failed
  search       tsvector      -- generated from transcript
```

One flat timeline with search. Tags, folders and sharing are not in v1.

## Running it

```bash
npm install
cp .env.example .env.local   # DATABASE_URL, AUTH_SECRET, RECORDER_PASSPHRASE
npm run migrate
npm run dev                  # http://localhost:3000
```

Transcription is optional. Leave `TRANSCRIBE_URL` empty and everything still works — recordings
upload, and the transcript is whatever you type. To run the sidecar locally:

```bash
python3 -m venv .wvenv && ./.wvenv/bin/pip install -r services/whisper/requirements.txt
WHISPER_MODEL=base PORT=8001 ./.wvenv/bin/python services/whisper/app.py
```

`TRANSCRIBE_LANG=fr` pins the language; leave it empty to let whisper detect it per note.

## Deploy notes

- Two Coolify applications from this same repo: `recorder` (Dockerfile at the root, port 3000,
  volume `/data`) and `recorder-whisper` (`base_directory: /services/whisper`, port 8000, no
  public domain). `TRANSCRIBE_URL` points at the whisper app by its container UUID.
- The whisper image bakes the `small` model in at build time, so a restart never waits on a
  download. It answers `/health` and `/` so the platform healthcheck passes.
- `AUTH_SECRET` and `RECORDER_PASSPHRASE` are Coolify env vars; rotating `AUTH_SECRET` logs every
  device out.

## Deliberately out of scope

Multi-user accounts, sharing, background recording while the screen is locked (Android Chrome
keeps recording only while the tab is in the foreground; iOS is not a target), audio editing, and
cross-device sync beyond what the server already provides.
