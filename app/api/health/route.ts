import { NextResponse } from 'next/server';
import { pool } from '@/lib/pool';
import { ensureMigrations } from '@/lib/migrate';

export async function GET() {
  try {
    await ensureMigrations();
    const { rows } = await pool.query<{ count: string }>('SELECT count(*)::text AS count FROM notes');
    const url = process.env.TRANSCRIBE_URL;
    let reachable = false;
    if (url) {
      reachable = await fetch(`${url.replace(/\/$/, '')}/health`, { signal: AbortSignal.timeout(3000) })
        .then((r) => r.ok)
        .catch(() => false);
    }
    return NextResponse.json({
      ok: true,
      notes: Number(rows[0]?.count ?? 0),
      transcribe: { configured: Boolean(url), reachable },
    });
  } catch (err) {
    return NextResponse.json({ ok: false, error: (err as Error).message }, { status: 503 });
  }
}
