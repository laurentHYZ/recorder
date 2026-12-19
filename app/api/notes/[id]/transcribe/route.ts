import { NextResponse, type NextRequest } from 'next/server';
import { transcribeNote } from '@/lib/transcribe';

export async function POST(_req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  if (!process.env.TRANSCRIBE_URL) {
    return NextResponse.json({ error: 'transcription is not configured (TRANSCRIBE_URL)' }, { status: 503 });
  }
  const result = await transcribeNote(id);
  if (!result) return NextResponse.json({ error: 'transcription failed' }, { status: 502 });
  return NextResponse.json(result);
}
