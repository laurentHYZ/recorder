'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { syncPending } from '@/lib/queue';

/** Flushes anything still queued on the device whenever the timeline is opened. */
export default function SyncOnLoad() {
  const router = useRouter();
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const res = await syncPending().catch(() => null);
      if (!cancelled && res?.uploaded) router.refresh();
    })();
    return () => {
      cancelled = true;
    };
  }, [router]);
  return null;
}
