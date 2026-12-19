-- 0001_init.sql — voice notes, one row per recording.

CREATE TABLE IF NOT EXISTS notes (
  id           uuid PRIMARY KEY,
  recorded_at  timestamptz NOT NULL,
  created_at   timestamptz NOT NULL DEFAULT now(),
  duration_ms  integer     NOT NULL DEFAULT 0,
  mime         text        NOT NULL DEFAULT 'audio/webm',
  size_bytes   bigint      NOT NULL DEFAULT 0,
  audio_path   text        NOT NULL,
  transcript   text        NOT NULL DEFAULT '',
  lang         text,
  status       text        NOT NULL DEFAULT 'uploaded',
  search       tsvector GENERATED ALWAYS AS (to_tsvector('simple', coalesce(transcript, ''))) STORED
);

CREATE INDEX IF NOT EXISTS notes_recorded_idx ON notes (recorded_at DESC);
CREATE INDEX IF NOT EXISTS notes_search_idx   ON notes USING gin (search);
