import { randomUUID } from 'node:crypto';
import { NextResponse, type NextRequest } from 'next/server';
import { pool } from '@/lib/pool';
import { ensureMigrations } from '@/lib/migrate';
import { listNotes } from '@/lib/notes';
import { saveAudio } from '@/lib/storage';
import { transcribeNote } from '@/lib/transcribe';

export const dynamic = 'force-dynamic';

const MAX_BYTES = 200 * 1024 * 1024; // 200 MB — hours of opus audio
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams.get('q') ?? undefined;
  const before = req.nextUrl.searchParams.get('before') ?? undefined;
  const limit = Number(req.nextUrl.searchParams.get('limit') ?? 100);
  return NextResponse.json({ notes: await listNotes({ q, before, limit }) });
}

/** Upload one recording. Idempotent on the client-generated id (offline retries are safe). */
export async function POST(req: NextRequest) {
  await ensureMigrations();

  const form = await req.formData().catch(() => null);
  if (!form) return NextResponse.json({ error: 'expected multipart/form-data' }, { status: 400 });

  const id = String(form.get('id') ?? '');
  if (!UUID.test(id)) return NextResponse.json({ error: 'invalid id' }, { status: 400 });

  const existing = await pool.query('SELECT id FROM notes WHERE id = $1', [id]);
  if (existing.rowCount) return NextResponse.json({ id, duplicate: true }, { status: 200 });

  const audio = form.get('audio');
  if (!(audio instanceof File) || audio.size === 0) {
    return NextResponse.json({ error: 'missing audio' }, { status: 400 });
  }
  if (audio.size > MAX_BYTES) return NextResponse.json({ error: 'audio too large' }, { status: 413 });

  const recordedAtRaw = String(form.get('recorded_at') ?? '');
  const recordedAt = new Date(recordedAtRaw);
  if (Number.isNaN(recordedAt.getTime())) {
    return NextResponse.json({ error: 'invalid recorded_at' }, { status: 400 });
  }

  const durationMs = Math.max(0, Math.round(Number(form.get('duration_ms') ?? 0)) || 0);
  const bytes = new Uint8Array(await audio.arrayBuffer());
  const { rel, size } = await saveAudio(id || randomUUID(), bytes);

  await pool.query(
    `INSERT INTO notes (id, recorded_at, duration_ms, mime, size_bytes, audio_path, status)
     VALUES ($1, $2, $3, $4, $5, $6, 'uploaded')`,
    [id, recordedAt.toISOString(), durationMs, audio.type || 'audio/webm', size, rel],
  );

  // Transcription runs in the background; the recording is already safe on disk.
  void transcribeNote(id);

  return NextResponse.json({ id, size }, { status: 201 });
}
