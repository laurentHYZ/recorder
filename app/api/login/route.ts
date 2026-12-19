import { NextResponse, type NextRequest } from 'next/server';
import { checkPassphrase, loginAllowed, recordFailure, resetFailures } from '@/lib/passphrase';
import { SESSION_COOKIE, SESSION_DAYS, signSession } from '@/lib/session';

export async function POST(req: NextRequest) {
  // No passphrase configured: the app is open, signing in is a no-op.
  if (!process.env.RECORDER_PASSPHRASE) {
    return NextResponse.json({ ok: true, authDisabled: true });
  }

  if (!loginAllowed()) {
    return NextResponse.json({ error: 'too many attempts, wait a few minutes' }, { status: 429 });
  }

  let passphrase = '';
  try {
    const body = (await req.json()) as { passphrase?: string };
    passphrase = body.passphrase ?? '';
  } catch {
    return NextResponse.json({ error: 'bad request' }, { status: 400 });
  }

  if (!process.env.RECORDER_PASSPHRASE) {
    return NextResponse.json({ error: 'RECORDER_PASSPHRASE is not set on the server' }, { status: 500 });
  }
  if (!checkPassphrase(passphrase)) {
    recordFailure();
    return NextResponse.json({ error: 'wrong passphrase' }, { status: 401 });
  }

  resetFailures();
  const token = await signSession();
  const res = NextResponse.json({ ok: true });
  res.cookies.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: SESSION_DAYS * 24 * 60 * 60,
  });
  return res;
}
