import { NextResponse, type NextRequest } from 'next/server';
import { pool } from '@/lib/pool';
import { getNote } from '@/lib/notes';
import { readAudio } from '@/lib/storage';

export async function GET(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const note = await getNote(id);
  if (!note) return NextResponse.json({ error: 'not found' }, { status: 404 });

  const { rows } = await pool.query<{ audio_path: string }>(
    'SELECT audio_path FROM notes WHERE id = $1',
    [id],
  );
  if (!rows[0]) return NextResponse.json({ error: 'not found' }, { status: 404 });

  const bytes = new Uint8Array(await readAudio(rows[0].audio_path));
  const total = bytes.byteLength;
  const headers = new Headers({
    'Content-Type': note.mime || 'audio/webm',
    'Accept-Ranges': 'bytes',
    'Cache-Control': 'private, max-age=31536000, immutable',
  });

  // Range support so <audio> can seek inside long notes.
  const range = req.headers.get('range');
  const match = range?.match(/bytes=(\d*)-(\d*)/);
  if (match) {
    const start = match[1] ? Number(match[1]) : 0;
    const end = match[2] ? Math.min(Number(match[2]), total - 1) : total - 1;
    if (start >= total || start > end) {
      headers.set('Content-Range', `bytes */${total}`);
      return new NextResponse(null, { status: 416, headers });
    }
    const slice = bytes.subarray(start, end + 1);
    headers.set('Content-Range', `bytes ${start}-${end}/${total}`);
    headers.set('Content-Length', String(slice.byteLength));
    return new NextResponse(new Uint8Array(slice).buffer, { status: 206, headers });
  }

  headers.set('Content-Length', String(total));
  return new NextResponse(bytes.buffer, { status: 200, headers });
}
