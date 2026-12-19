# Recorder

A PWA for capturing voice notes through the day. Open it, tap once, talk, done — the note is
saved, transcribed, and searchable later.

## Proposed stack

Chosen to match the house stack used by `academy`, `santa` and `standup`, so it deploys the same
way (Coolify, one Dockerfile, push-to-deploy from `main`).

| Layer | Choice | Why |
| --- | --- | --- |
| App | **Next.js 15 (App Router) + React 19 + TypeScript** | Same as the other apps; route handlers give us an API without a second service. |
| Styling | **Plain CSS modules / one global stylesheet** | No Tailwind build step to maintain for a single-screen app. |
| PWA | **Web App Manifest + hand-written service worker** | Installable on iOS/Android, works offline. No plugin magic. |
| Recording | **MediaRecorder API → `audio/webm;codecs=opus`** | Native in every modern mobile browser, ~1 MB per 10 min. |
| Local store | **IndexedDB** (`idb` wrapper) | A note is written to the device *before* any network call — never lose a recording in a tunnel. |
| Sync | **Queue in IndexedDB → `POST /api/notes`** | Offline first: pending notes upload when connectivity returns (Background Sync where supported). |
| Server | **Next.js route handlers** | `/api/notes`, `/api/notes/:id`, `/api/notes/:id/audio`. |
| Database | **Postgres 18 + `pg` (no ORM, SQL migrations)** | Same pattern as `academy`: numbered `migrations/*.sql`, checksummed, run at boot. |
| Auth | **Single-user passphrase → signed JWT cookie (`jose`)** | It is a personal notebook, not a SaaS. Magic link only if you want it multi-device/account based. |
| Transcription | **faster-whisper sidecar (`small`, CPU int8) behind `POST /api/transcribe`** | Same engine already proven on the dev box; a 30 s note transcribes in seconds, French + English out of the box. Groq Whisper API as a drop-in alternative if CPU load becomes an issue. |
| Search | **Postgres full-text (`tsvector`, french + english config)** | Autocomplete over transcripts with zero extra infrastructure. |
| Audio storage | **Local volume (Docker volume on the Coolify host)** | Small files, single user; S3 only if it grows. |
| Deploy | **Coolify → `recorder.apps.blueocean.monster`** | Wildcard DNS already covers it. |

### Transcription options (pick one)
1. **Server-side faster-whisper sidecar** — private, no per-minute cost, ~2 min of audio per core-minute. Recommended.
2. **Groq `whisper-large-v3`** — fastest and most accurate, needs an API key, audio leaves the box.
3. **Browser Web Speech API** — free and instant but Chrome/Safari send audio to their clouds and it stops when the screen locks.

## Data model (first pass)

```
note
  id           uuid pk
  recorded_at  timestamptz   -- when the user pressed record (client clock, authoritative)
  created_at   timestamptz   -- when the server received it
  duration_ms  int
  mime         text
  audio_path   text          -- /data/audio/<id>.webm
  transcript   text
  lang         text          -- 'fr' | 'en' | null
  status       text          -- uploaded | transcribing | ready | failed
  search       tsvector      -- generated from transcript
```

Tags, folders and sharing come later; the first version is one flat timeline with search.

## Screens

1. **Timeline** — reverse-chronological cards: time, duration, transcript excerpt, one-tap play.
2. **Record** — full-screen sheet, big timer, waveform-ish level meter, stop = save + queue upload.
3. **Note detail** — audio player, editable transcript, copy / share text, delete.
4. **Search** — one input over transcripts.

## Non-goals (v1)

Multi-user accounts, sharing, background recording while the phone is locked on iOS
(Safari stops `MediaRecorder` when the tab is backgrounded — the app records in the foreground only),
audio editing, and cloud sync across devices beyond what Postgres already gives us.

## Status

Repository created; stack pending approval. Next step is a scaffold: app shell, recorder + IndexedDB
queue, `/api/notes`, one migration, Dockerfile — deployable before transcription is wired in.
