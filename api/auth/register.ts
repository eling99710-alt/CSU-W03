import bcrypt from 'bcryptjs';
import { ensureUsersTable, getSql, UserRole, UserStatus } from '../_lib/db.js';
import { buildAuthCookie, SessionUser, signSessionToken } from '../_lib/auth.js';

export default async function handler(req: any, res: any) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body || {};
    const email = String(body.email ?? '').trim().toLowerCase();
    const name = String(body.name ?? '').trim();
    const password = String(body.password ?? '');

    if (!email || !email.includes('@')) {
      return res.status(400).json({ error: '請輸入有效的 Email 格式。' });
    }
    if (!name) {
      return res.status(400).json({ error: '請輸入顯示名稱（姓名）。' });
    }
    if (password.length < 6) {
      return res.status(400).json({ error: '密碼長度至少需要 6 個字元。' });
    }

    await ensureUsersTable();
    const sql = getSql();

    const existing = await sql`SELECT id FROM users WHERE email = ${email} LIMIT 1`;
    if (existing.length > 0) {
      return res.status(409).json({ error: '此 Email 已經註冊過了。' });
    }

    const countRows = await sql`SELECT COUNT(*)::int AS total FROM users`;
    const isFirstUser = Number(countRows[0]?.total ?? 0) === 0;

    const role: UserRole = isFirstUser ? 'admin' : 'user';
    const status: UserStatus = isFirstUser ? 'active' : 'pending';
    const passwordHash = await bcrypt.hash(password, 10);

    const inserted = await sql`
      INSERT INTO users (email, name, password_hash, role, status)
      VALUES (${email}, ${name}, ${passwordHash}, ${role}, ${status})
      RETURNING id, email, name, role, status
    `;

    const user = inserted[0] as SessionUser;

    if (user.status === 'active') {
      const token = await signSessionToken(user);
      res.setHeader('Set-Cookie', buildAuthCookie(token));
      return res.status(201).json({
        user,
        message: '註冊成功！您是第一位註冊者，已自動設為管理員並登入。',
      });
    }

    return res.status(201).json({
      user: null,
      pending: true,
      message: '註冊成功！您的帳號目前為「待審核」狀態，請等候管理員核准後再登入。',
    });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || '註冊時發生伺服器錯誤。' });
  }
}
