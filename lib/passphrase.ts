import { createHash, timingSafeEqual } from 'node:crypto';

/** Constant-time passphrase check, length-independent (compare sha256 digests). */
export function checkPassphrase(input: string): boolean {
  const expected = process.env.RECORDER_PASSPHRASE;
  if (!expected || expected.length < 8) return false;
  const a = createHash('sha256').update(input).digest();
  const b = createHash('sha256').update(expected).digest();
  return timingSafeEqual(a, b);
}

/** Very small in-memory throttle: 8 wrong tries per 15 minutes, then 15 minutes off. */
const failures = { count: 0, firstAt: 0, blockedUntil: 0 };

export function loginAllowed(): boolean {
  const now = Date.now();
  if (failures.blockedUntil > now) return false;
  if (now - failures.firstAt > 15 * 60_000) {
    failures.count = 0;
    failures.firstAt = 0;
  }
  return true;
}

export function recordFailure(): void {
  const now = Date.now();
  if (!failures.firstAt) failures.firstAt = now;
  failures.count += 1;
  if (failures.count >= 8) failures.blockedUntil = now + 15 * 60_000;
}

export function resetFailures(): void {
  failures.count = 0;
  failures.firstAt = 0;
  failures.blockedUntil = 0;
}
