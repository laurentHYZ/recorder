'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';

export default function TranscriptEditor({ id, initial }: { id: string; initial: string }) {
  const router = useRouter();
  const [text, setText] = useState(initial);
  const [state, setState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [busy, setBusy] = useState(false);

  const dirty = text !== initial;

  async function save() {
    setState('saving');
    const res = await fetch(`/api/notes/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ transcript: text }),
    }).catch(() => null);
    if (!res?.ok) {
      setState('error');
      return;
    }
    setState('saved');
    router.refresh();
  }

  async function retranscribe() {
    setBusy(true);
    setState('idle');
    await fetch(`/api/notes/${id}/transcribe`, { method: 'POST' }).catch(() => null);
    setBusy(false);
    router.refresh();
  }

  async function copy() {
    await navigator.clipboard.writeText(text).catch(() => {});
    setState('saved');
  }

  async function remove() {
    if (!confirm('Delete this note and its audio? This cannot be undone.')) return;
    await fetch(`/api/notes/${id}`, { method: 'DELETE' });
    router.replace('/');
    router.refresh();
  }

  return (
    <div>
      <textarea value={text} onChange={(e) => setText(e.target.value)} placeholder="Transcript" spellCheck />
      <div className="row">
        <button className="primary" onClick={save} disabled={!dirty || state === 'saving'}>
          {state === 'saving' ? 'Saving…' : state === 'saved' ? 'Saved' : 'Save'}
        </button>
        <button className="ghost" onClick={retranscribe} disabled={busy}>
          {busy ? 'Transcribing…' : 'Re-transcribe'}
        </button>
        <button className="ghost" onClick={copy}>
          Copy text
        </button>
        <span className="spacer" />
        <button className="danger" onClick={remove}>
          Delete
        </button>
      </div>
      {state === 'error' && <p className="error">Could not save — check your connection.</p>}
    </div>
  );
}
