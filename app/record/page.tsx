import Link from 'next/link';
import Recorder from '@/components/Recorder';

export const metadata = { title: 'Record — Recorder' };

export default function RecordPage() {
  return (
    <main className="app">
      <header className="top">
        <Link href="/" className="ghost">
          ← Notes
        </Link>
        <span className="spacer" />
        <span className="brand" style={{ fontSize: 15, color: 'var(--dim)' }}>
          New note
        </span>
      </header>
      <Recorder />
    </main>
  );
}
