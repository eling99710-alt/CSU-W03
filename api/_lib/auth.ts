import { SignJWT, jwtVerify } from 'jose';
import { DbUser, ensureUsersTable, getSql, UserRole, UserStatus } from './db.js';

export const AUTH_COOKIE_NAME = 'lab_auth_token';

export interface SessionUser {
  id: number;
  email: string;
  name: string;
  role: UserRole;
  status: UserStatus;
}

function getSecretKey(): Uint8Array {
  const secret = process.env.AUTH_SECRET || process.env.DATABASE_URL || 'dev-fallback-secret-change-me';
  return new TextEncoder().encode(secret);
}

export async function signSessionToken(user: SessionUser): Promise<string> {
  return new SignJWT({
    sub: String(user.id),
    email: user.email,
    name: user.name,
    role: user.role,
  })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime('7d')
    .sign(getSecretKey());
}

export function buildAuthCookie(token: string, maxAgeSeconds = 60 * 60 * 24 * 7): string {
  const isProd = process.env.NODE_ENV === 'production';
  const parts = [
    `${AUTH_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${maxAgeSeconds}`,
  ];
  if (isProd) parts.push('Secure');
  return parts.join('; ');
}

export function clearAuthCookie(): string {
  return `${AUTH_COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`;
}

function parseCookieHeader(cookieHeader: string | undefined): Record<string, string> {
  if (!cookieHeader) return {};
  const result: Record<string, string> = {};
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) result[key] = decodeURIComponent(val);
  }
  return result;
}

export async function getSessionUser(cookieHeader: string | undefined): Promise<SessionUser | null> {
  const cookies = parseCookieHeader(cookieHeader);
  const token = cookies[AUTH_COOKIE_NAME];
  if (!token) return null;

  try {
    const { payload } = await jwtVerify(token, getSecretKey());
    const userId = Number(payload.sub);
    if (!Number.isFinite(userId)) return null;

    await ensureUsersTable();
    const sql = getSql();
    const rows = (await sql`
      SELECT id, email, name, role, status
      FROM users
      WHERE id = ${userId}
      LIMIT 1
    `) as Pick<DbUser, 'id' | 'email' | 'name' | 'role' | 'status'>[];

    const user = rows[0];
    if (!user || user.status !== 'active') return null;

    return {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      status: user.status,
    };
  } catch {
    return null;
  }
}
