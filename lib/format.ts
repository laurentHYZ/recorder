const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

/** "Today 09:14", "Yesterday 18:02", "Mon 12 Dec 08:40" — in the reader's timezone. */
export function whenLabel(iso: string, now = new Date()): string {
  const d = new Date(iso);
  const time = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  const sameDay = (a: Date, b: Date) =>
    a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);

  if (sameDay(d, now)) return `Today ${time}`;
  if (sameDay(d, yesterday)) return `Yesterday ${time}`;

  const label = d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
  const weekday = DAYS[d.getDay()].slice(0, 3);
  return d.getFullYear() === now.getFullYear()
    ? `${weekday} ${label} ${time}`
    : `${weekday} ${label} ${d.getFullYear()} ${time}`;
}

export function durationLabel(ms: number): string {
  const total = Math.round(ms / 1000);
  if (total < 60) return `${total}s`;
  const m = Math.floor(total / 60);
  const s = total % 60;
  return s ? `${m}m ${String(s).padStart(2, '0')}s` : `${m}m`;
}

export function dayKey(iso: string): string {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
