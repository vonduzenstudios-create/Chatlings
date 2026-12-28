import { createHmac, timingSafeEqual } from 'node:crypto';

function mac(secret: string, purpose: string, body: string): Buffer {
  return createHmac('sha256', secret).update(`${purpose}\n${body}`).digest();
}

/** Packs a value into a cookie that players can read but not change. */
export function seal(secret: string, purpose: string, value: unknown, expiresAt: number): string {
  const body = Buffer.from(JSON.stringify({ value, expiresAt })).toString('base64url');
  return `${body}.${mac(secret, purpose, body).toString('base64url')}`;
}

export function unseal(secret: string, purpose: string, token: string | undefined, now: number): unknown {
  if (!token) return null;
  const dot = token.indexOf('.');
  if (dot < 0) return null;
  const body = token.slice(0, dot);
  const given = Buffer.from(token.slice(dot + 1), 'base64url');
  const wanted = mac(secret, purpose, body);
  if (given.length !== wanted.length || !timingSafeEqual(given, wanted)) return null;
  const { value, expiresAt } = JSON.parse(Buffer.from(body, 'base64url').toString()) as {
    value: unknown;
    expiresAt: number;
  };
  return expiresAt > now ? value : null;
}

export function readCookies(header: string | undefined): Map<string, string> {
  const cookies = new Map<string, string>();
  for (const part of (header ?? '').split(';')) {
    const eq = part.indexOf('=');
    if (eq > 0) cookies.set(part.slice(0, eq).trim(), part.slice(eq + 1).trim());
  }
  return cookies;
}

export function setCookie(name: string, value: string, maxAgeSeconds: number, secure: boolean): string {
  return `${name}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAgeSeconds}${secure ? '; Secure' : ''}`;
}
