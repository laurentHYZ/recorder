import { pool } from './pool';
import { ensureMigrations } from './migrate';

export type Note = {
  id: string;
  recorded_at: string;
  created_at: string;
  duration_ms: number;
  mime: string;
  size_bytes: number;
  transcript: string;
  lang: string | null;
  status: 'uploaded' | 'transcribing' | 'ready' | 'failed';
};

const COLUMNS = `id, recorded_at, created_at, duration_ms, mime, size_bytes, transcript, lang, status`;

export async function listNotes(opts: { q?: string; limit?: number; before?: string } = {}): Promise<Note[]> {
  await ensureMigrations();
  const limit = Math.min(Math.max(opts.limit ?? 100, 1), 500);
  const q = opts.q?.trim();

  if (q) {
    const { rows } = await pool.query<Note>(
      `SELECT ${COLUMNS} FROM notes
        WHERE search @@ websearch_to_tsquery('simple', $1) OR transcript ILIKE $2
        ORDER BY recorded_at DESC LIMIT $3`,
      [q, `%${q}%`, limit],
    );
    return rows;
  }

  const { rows } = await pool.query<Note>(
    `SELECT ${COLUMNS} FROM notes
      ${opts.before ? 'WHERE recorded_at < $2' : ''}
      ORDER BY recorded_at DESC LIMIT $1`,
    opts.before ? [limit, opts.before] : [limit],
  );
  return rows;
}

export async function getNote(id: string): Promise<Note | null> {
  await ensureMigrations();
  const { rows } = await pool.query<Note>(`SELECT ${COLUMNS} FROM notes WHERE id = $1`, [id]);
  return rows[0] ?? null;
}

export async function countNotes(): Promise<number> {
  await ensureMigrations();
  const { rows } = await pool.query<{ count: string }>('SELECT count(*)::text AS count FROM notes');
  return Number(rows[0]?.count ?? 0);
}
