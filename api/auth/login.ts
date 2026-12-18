import bcrypt from 'bcryptjs';
import { DbUser, ensureUsersTable, getSql } from '../_lib/db.js';
import { buildAuthCookie, SessionUser, signSessionToken } from '../_lib/auth.js';

export default async function handler(req: any, res: any) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body || {};
    const email = String(body.email ?? '').trim().toLowerCase();
    const password = String(body.password ?? '');

    if (!email || !password) {
      return res.status(400).json({ error: '請輸入 Email 與密碼。' });
    }

    await ensureUsersTable();
    const sql = getSql();

    const rows = (await sql`
      SELECT id, email, name, password_hash, role, status
      FROM users
      WHERE email = ${email}
      LIMIT 1
    `) as DbUser[];

    const user = rows[0];
    if (!user) {
      return res.status(401).json({ error: 'Email 或密碼錯誤。' });
    }

    const match = await bcrypt.compare(password, user.password_hash);
    if (!match) {
      return res.status(401).json({ error: 'Email 或密碼錯誤。' });
    }

    if (user.status === 'pending') {
      return res.status(403).json({
        error: '您的帳號尚待管理員審核，核准後即可登入。',
      });
    }

    if (user.status === 'disabled') {
      return res.status(403).json({
        error: '您的帳號已被停用，請聯繫管理員。',
      });
    }

    const sessionUser: SessionUser = {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      status: user.status,
    };

    const token = await signSessionToken(sessionUser);
    res.setHeader('Set-Cookie', buildAuthCookie(token));

    return res.status(200).json({ user: sessionUser });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || '登入時發生伺服器錯誤。' });
  }
}
