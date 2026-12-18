import { getSessionUser } from '../_lib/auth.js';

export default async function handler(req: any, res: any) {
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const user = await getSessionUser(req.headers?.cookie);
  if (!user) {
    return res.status(401).json({ user: null });
  }
  return res.status(200).json({ user });
}
