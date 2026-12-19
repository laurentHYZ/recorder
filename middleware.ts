import { NextResponse, type NextRequest } from 'next/server';
import { hasValidSession, SESSION_COOKIE } from '@/lib/session';

const PUBLIC = ['/login', '/api/login', '/api/health', '/manifest.webmanifest', '/sw.js'];

/**
 * Auth is opt-in: with no RECORDER_PASSPHRASE set, the app is open (personal,
 * single-user notebook). Set the passphrase and the same routes become gated.
 */
export function authEnabled(): boolean {
  return Boolean(process.env.RECORDER_PASSPHRASE);
}

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  if (!authEnabled()) {
    if (pathname === '/login') {
      const url = req.nextUrl.clone();
      url.pathname = '/';
      url.search = '';
      return NextResponse.redirect(url);
    }
    return NextResponse.next();
  }

  if (PUBLIC.some((p) => pathname === p || pathname.startsWith(`${p}/`))) {
    return NextResponse.next();
  }

  let ok = false;
  try {
    ok = await hasValidSession(req.cookies.get(SESSION_COOKIE)?.value);
  } catch {
    ok = false; // AUTH_SECRET missing/short: fail closed, /login explains
  }
  if (ok) return NextResponse.next();

  if (pathname.startsWith('/api/')) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }
  const url = req.nextUrl.clone();
  url.pathname = '/login';
  url.search = '';
  return NextResponse.redirect(url);
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|icons/|favicon.ico).*)'],
};
