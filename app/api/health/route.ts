import { NextResponse } from 'next/server';
import { pool } from '@/lib/pool';
import { ensureMigrations } from '@/lib/migrate';

export async function GET() {
  try {
    await ensureMigrations();
    const { rows } = await pool.query<{ count: string }>('SELECT count(*)::text AS count FROM notes');
    return NextResponse.json({
      ok: true,
      notes: Number(rows[0]?.count ?? 0),
      transcribe: Boolean(process.env.TRANSCRIBE_URL),
    });
  } catch (err) {
    return NextResponse.json({ ok: false, error: (err as Error).message }, { status: 503 });
  }
}
