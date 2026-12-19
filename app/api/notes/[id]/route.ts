import { NextResponse, type NextRequest } from 'next/server';
import { pool } from '@/lib/pool';
import { getNote } from '@/lib/notes';
import { removeAudio } from '@/lib/storage';

export async function GET(_req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const note = await getNote(id);
  if (!note) return NextResponse.json({ error: 'not found' }, { status: 404 });
  return NextResponse.json({ note });
}

/** Only the transcript is editable by hand. */
export async function PATCH(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const body = (await req.json().catch(() => null)) as { transcript?: string } | null;
  if (!body || typeof body.transcript !== 'string') {
    return NextResponse.json({ error: 'expected { transcript }' }, { status: 400 });
  }
  const { rowCount } = await pool.query(
    `UPDATE notes SET transcript = $2, status = 'ready' WHERE id = $1`,
    [id, body.transcript.slice(0, 20_000)],
  );
  if (!rowCount) return NextResponse.json({ error: 'not found' }, { status: 404 });
  return NextResponse.json({ ok: true });
}

export async function DELETE(_req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const { rows } = await pool.query<{ audio_path: string }>(
    'DELETE FROM notes WHERE id = $1 RETURNING audio_path',
    [id],
  );
  if (!rows[0]) return NextResponse.json({ error: 'not found' }, { status: 404 });
  await removeAudio(rows[0].audio_path);
  return NextResponse.json({ ok: true });
}
