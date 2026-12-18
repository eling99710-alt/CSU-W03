export type UserRole = 'admin' | 'user';
export type UserStatus = 'active' | 'pending' | 'disabled';

export interface AuthUser {
  id: number;
  email: string;
  name: string;
  role: UserRole;
  status: UserStatus;
  created_at?: string;
}
