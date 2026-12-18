import { neon } from '@neondatabase/serverless';

export type UserRole = 'admin' | 'user';
export type UserStatus = 'active' | 'pending' | 'disabled';

export interface DbUser {
  id: number;
  email: string;
  name: string;
  password_hash: string;
  role: UserRole;
  status: UserStatus;
  created_at: string;
}

export function getSql() {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error('缺少 DATABASE_URL 環境變數，無法連線至 Neon 資料庫。');
  }
  return neon(url);
}

let tableInitialized = false;

export async function ensureUsersTable() {
  if (tableInitialized) return;
  const sql = getSql();
  await sql`
    CREATE TABLE IF NOT EXISTS users (
      id SERIAL PRIMARY KEY,
      email TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'user',
      status TEXT NOT NULL DEFAULT 'pending',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `;
  tableInitialized = true;
}
