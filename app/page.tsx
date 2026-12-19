import Link from 'next/link';
import { listNotes } from '@/lib/notes';
import { dayKey, durationLabel, whenLabel } from '@/lib/format';
import SyncOnLoad from '@/components/SyncOnLoad';
import LockButton from '@/components/LockButton';

export const dynamic = 'force-dynamic';

export default async function TimelinePage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const { q } = await searchParams;
  const notes = await listNotes({ q, limit: 200 });
  const now = new Date();
  const authRequired = Boolean(process.env.RECORDER_PASSPHRASE);

  // Group by calendar day, so a long timeline still reads as a journal.
  const groups: { key: string; label: string; notes: typeof notes }[] = [];
  for (const note of notes) {
    const key = dayKey(note.recorded_at);
    const last = groups[groups.length - 1];
    if (last?.key === key) last.notes.push(note);
    else
      groups.push({
        key,
        label: new Date(note.recorded_at).toLocaleDateString(undefined, {
          weekday: 'long',
          day: 'numeric',
          month: 'long',
        }),
        notes: [note],
      });
  }

  return (
    <main className="app">
      <SyncOnLoad />
      <header className="top">
        <Link href="/" className="brand">
          <span className="dot" /> Recorder
        </Link>
        <span className="spacer" />
        {authRequired && <LockButton />}
      </header>

      <form action="/" method="get">
        <input
          className="search"
          type="search"
          name="q"
          defaultValue={q ?? ''}
          placeholder="Search your notes…"
          enterKeyHint="search"
        />
      </form>

      {notes.length === 0 && (
        <div className="empty-state">
          {q ? (
            <>Nothing matches “{q}”.</>
          ) : (
            <>
              No notes yet.
              <br />
              Tap the button below and start talking.
            </>
          )}
        </div>
      )}

      {groups.map((group) => (
        <section key={group.key}>
          <div className="note-head" style={{ margin: '18px 0 8px' }}>
            <span className="note-when" style={{ textTransform: 'capitalize' }}>
              {group.label}
            </span>
          </div>
          {group.notes.map((note) => (
            <Link key={note.id} href={`/notes/${note.id}`} className="note">
              <div className="note-head">
                <span>{whenLabel(note.recorded_at, now)}</span>
                <span>· {durationLabel(note.duration_ms)}</span>
                {note.status !== 'ready' && (
                  <span className={`chip ${note.status}`}>
                    {note.status === 'transcribing' ? 'transcribing…' : note.status === 'failed' ? 'no transcript' : 'queued'}
                  </span>
                )}
              </div>
              <p className={`note-text ${note.transcript ? '' : 'empty'}`}>
                {note.transcript
                  ? truncate(note.transcript, 220)
                  : note.status === 'ready'
                    ? 'No speech detected — open to type it.'
                    : 'Waiting for the transcript — open to retry.'}
              </p>
            </Link>
          ))}
        </section>
      ))}

      <Link href="/record" className="fab" aria-label="Record a note">
        <svg width="26" height="26" viewBox="0 0 24 24" fill="none" aria-hidden>
          <path
            d="M12 3a3 3 0 0 1 3 3v6a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3Z"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <path d="M5 11a7 7 0 0 0 14 0M12 18v3" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        </svg>
      </Link>
    </main>
  );
}

function truncate(text: string, max: number): string {
  return text.length > max ? `${text.slice(0, max).trimEnd()}…` : text;
}
