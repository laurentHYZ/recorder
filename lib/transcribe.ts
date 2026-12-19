import { pool } from './pool';
import { readAudio } from './storage';

export type Transcript = { text: string; lang: string | null };

/**
 * Sends one note to the whisper sidecar and stores the transcript.
 * Never throws: a transcription failure only flips the row to 'failed' so the
 * recording itself is never at risk.
 */
export async function transcribeNote(id: string): Promise<Transcript | null> {
  const base = process.env.TRANSCRIBE_URL?.replace(/\/$/, '');
  if (!base) return null;

  const { rows } = await pool.query<{ audio_path: string }>(
    'SELECT audio_path FROM notes WHERE id = $1',
    [id],
  );
  const note = rows[0];
  if (!note) return null;

  await pool.query(`UPDATE notes SET status = 'transcribing' WHERE id = $1`, [id]);

  try {
    const bytes = new Uint8Array(await readAudio(note.audio_path)); // copy into a plain ArrayBuffer
    const form = new FormData();
    form.append('audio', new Blob([bytes.buffer], { type: 'audio/webm' }), `${id}.webm`);
    form.append('language', process.env.TRANSCRIBE_LANG ?? '');

    const res = await fetch(`${base}/transcribe`, {
      method: 'POST',
      headers: process.env.TRANSCRIBE_TOKEN ? { 'X-Whisper-Token': process.env.TRANSCRIBE_TOKEN } : undefined,
      body: form,
      signal: AbortSignal.timeout(Number(process.env.TRANSCRIBE_TIMEOUT_MS ?? 180_000)),
    });
    if (!res.ok) throw new Error(`whisper ${res.status}: ${(await res.text()).slice(0, 300)}`);

    const data = (await res.json()) as { text?: string; language?: string | null };
    const text = (data.text ?? '').trim();
    const lang = data.language ?? null;

    await pool.query(`UPDATE notes SET transcript = $2, lang = $3, status = 'ready' WHERE id = $1`, [
      id,
      text,
      lang,
    ]);
    return { text, lang };
  } catch (err) {
    console.error(`[transcribe] ${id} failed:`, (err as Error).message);
    await pool
      .query(`UPDATE notes SET status = 'failed' WHERE id = $1 AND status = 'transcribing'`, [id])
      .catch(() => {});
    return null;
  }
}
