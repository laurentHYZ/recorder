'use client';

import { deletePending, listPending, putPending, type PendingNote } from './idb';

/**
 * Uploads every note waiting in IndexedDB. Safe to call often: the server is
 * idempotent on the note id, so a retry after a half-finished upload is a no-op.
 */
export async function syncPending(): Promise<{ uploaded: number; pending: number }> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return { uploaded: 0, pending: (await listPending()).length };
  }

  let uploaded = 0;
  const items = (await listPending()).sort((a, b) => a.recorded_at.localeCompare(b.recorded_at));

  for (const item of items) {
    const form = new FormData();
    form.append('id', item.id);
    form.append('recorded_at', item.recorded_at);
    form.append('duration_ms', String(item.duration_ms));
    form.append('audio', new File([item.blob], `${item.id}.webm`, { type: item.mime }));

    try {
      const res = await fetch('/api/notes', { method: 'POST', body: form });
      if (res.ok) {
        await deletePending(item.id);
        uploaded += 1;
        continue;
      }
      if (res.status === 401) break; // session expired: keep everything, ask to log in again
      if (res.status >= 500 || res.status === 429) break; // server trouble: stop, retry later
      // 4xx on the payload itself: drop it so the queue cannot jam forever
      await deletePending(item.id);
    } catch {
      break; // offline again mid-flight
    }
  }

  return { uploaded, pending: (await listPending()).length };
}

export async function enqueue(note: PendingNote): Promise<void> {
  await putPending(note);
}

export async function pendingCount(): Promise<number> {
  try {
    return (await listPending()).length;
  } catch {
    return 0;
  }
}
