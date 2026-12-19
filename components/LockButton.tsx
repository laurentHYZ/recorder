'use client';

import { useRouter } from 'next/navigation';

export default function LockButton() {
  const router = useRouter();
  return (
    <button
      className="ghost"
      onClick={async () => {
        await fetch('/api/logout', { method: 'POST' });
        router.replace('/login');
        router.refresh();
      }}
    >
      Lock
    </button>
  );
}
