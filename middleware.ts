import { NextResponse, type NextRequest } from 'next/server';
import { hasValidSession, SESSION_COOKIE } from '@/lib/session';

const PUBLIC = ['/login', '/api/login', '/api/health', '/manifest.webmanifest', '/sw.js'];

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  if (PUBLIC.some((p) => pathname === p || pathname.startsWith(`${p}/`))) {
    return NextResponse.next();
  }

  let ok = false;
  try {
    ok = await hasValidSession(req.cookies.get(SESSION_COOKIE)?.value);
  } catch {
    ok = false; // misconfigured AUTH_SECRET: fail closed, /login will explain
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
