import { ensureUsersTable, getSql, UserStatus } from '../_lib/db.js';
import { getSessionUser } from '../_lib/auth.js';

export default async function handler(req: any, res: any) {
  const sessionUser = await getSessionUser(req.headers?.cookie);
  if (!sessionUser) {
    return res.status(401).json({ error: '請先登入。' });
  }
  if (sessionUser.role !== 'admin') {
    return res.status(403).json({ error: '只有管理員可以存取此功能。' });
  }

  await ensureUsersTable();
  const sql = getSql();

  if (req.method === 'GET') {
    const users = await sql`
      SELECT id, email, name, role, status, created_at
      FROM users
      ORDER BY created_at ASC
    `;
    return res.status(200).json({ users });
  }

  if (req.method === 'PATCH') {
    const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body || {};
    const targetId = Number(body.userId);
    const nextStatus = String(body.status ?? '') as UserStatus;

    if (!Number.isFinite(targetId)) {
      return res.status(400).json({ error: '無效的會員 ID。' });
    }
    if (nextStatus !== 'active' && nextStatus !== 'disabled') {
      return res.status(400).json({ error: '無效的狀態值。' });
    }
    if (targetId === sessionUser.id && nextStatus === 'disabled') {
      return res.status(400).json({ error: '管理員無法停用自己的帳號。' });
    }

    const updated = await sql`
      UPDATE users
      SET status = ${nextStatus}
      WHERE id = ${targetId}
      RETURNING id, email, name, role, status, created_at
    `;

    if (updated.length === 0) {
      return res.status(404).json({ error: '找不到該會員帳號。' });
    }

    return res.status(200).json({ user: updated[0] });
  }

  return res.status(405).json({ error: 'Method not allowed' });
}
