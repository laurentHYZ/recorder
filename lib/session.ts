import { SignJWT, jwtVerify } from 'jose';

export const SESSION_COOKIE = 'recorder_session';
export const SESSION_DAYS = 90;

function secret(): Uint8Array {
  const value = process.env.AUTH_SECRET;
  if (!value || value.length < 16) {
    throw new Error('AUTH_SECRET is missing or too short (set a random 32+ char string)');
  }
  return new TextEncoder().encode(value);
}

export async function signSession(): Promise<string> {
  return new SignJWT({ sub: 'owner' })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime(`${SESSION_DAYS}d`)
    .sign(secret());
}

export async function hasValidSession(token: string | undefined): Promise<boolean> {
  if (!token) return false;
  try {
    const { payload } = await jwtVerify(token, secret(), { algorithms: ['HS256'] });
    return payload.sub === 'owner';
  } catch {
    return false;
  }
}
