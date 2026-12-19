import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getNote } from '@/lib/notes';
import { durationLabel, whenLabel } from '@/lib/format';
import TranscriptEditor from '@/components/TranscriptEditor';

export const dynamic = 'force-dynamic';

export default async function NotePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const note = await getNote(id);
  if (!note) notFound();

  return (
    <main className="app detail">
      <header className="top">
        <Link href="/" className="ghost">
          ← Notes
        </Link>
        <span className="spacer" />
        <span className="chip ready">{note.status}</span>
      </header>

      <h1 style={{ fontSize: 20, margin: '8px 0 2px' }}>{whenLabel(note.recorded_at)}</h1>
      <div className="meta">
        <span>{durationLabel(note.duration_ms)}</span>
        <span>{(note.size_bytes / 1024).toFixed(0)} KB</span>
        {note.lang && <span>{note.lang}</span>}
      </div>

      <audio controls preload="metadata" src={`/api/notes/${note.id}/audio`} />

      <TranscriptEditor id={note.id} initial={note.transcript} />
    </main>
  );
}
