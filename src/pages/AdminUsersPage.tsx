import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  RefreshCw,
  ShieldCheck,
  UserCheck,
  UserX,
  AlertCircle,
} from 'lucide-react';
import { AuthUser } from '../types/auth';

interface AdminUsersPageProps {
  currentUser: AuthUser;
}

export const AdminUsersPage: React.FC<AdminUsersPageProps> = ({ currentUser }) => {
  const [users, setUsers] = useState<AuthUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [updatingId, setUpdatingId] = useState<number | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const fetchUsers = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/admin/users');
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || '無法載入會員名單。');
        return;
      }
      setUsers(data.users || []);
    } catch {
      setErrorMsg('連線失敗，無法取得會員名單。');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchUsers();
  }, []);

  const handleUpdateStatus = async (userId: number, status: 'active' | 'disabled') => {
    setUpdatingId(userId);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/admin/users', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId, status }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || '更新帳號狀態失敗。');
        return;
      }
      setUsers(prev => prev.map(u => (u.id === userId ? data.user : u)));
    } catch {
      setErrorMsg('連線失敗，無法更新帳號狀態。');
    } finally {
      setUpdatingId(null);
    }
  };

  const pendingCount = users.filter(u => u.status === 'pending').length;

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-teal-50 border border-teal-200 flex items-center justify-center text-teal-600">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-800">管理員後台 — 會員帳號管理</h1>
            <p className="text-xs text-slate-500 mt-0.5">
              目前共有 {users.length} 位會員，其中{' '}
              <span className="font-semibold text-amber-600">{pendingCount} 位待審核</span>
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={fetchUsers}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold transition"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          重新整理名單
        </button>
      </div>

      {errorMsg && (
        <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 text-slate-600 text-xs">
              <tr>
                <th className="px-4 py-3">姓名</th>
                <th className="px-4 py-3">Email</th>
                <th className="px-4 py-3">角色</th>
                <th className="px-4 py-3">狀態</th>
                <th className="px-4 py-3">註冊時間</th>
                <th className="px-4 py-3 text-right">管理操作</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {users.map(u => {
                const isSelf = u.id === currentUser.id;
                const isBusy = updatingId === u.id;
                return (
                  <tr key={u.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-semibold text-slate-800">
                      {u.name}
                      {isSelf && (
                        <span className="ml-2 text-[10px] px-1.5 py-0.5 rounded bg-teal-100 text-teal-800">
                          你
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-600">{u.email}</td>
                    <td className="px-4 py-3 text-xs">
                      {u.role === 'admin' ? (
                        <span className="px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-800 font-semibold">
                          管理員
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
                          一般成員
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs">
                      {u.status === 'active' && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-medium">
                          <CheckCircle2 className="w-3 h-3" />
                          已啟用
                        </span>
                      )}
                      {u.status === 'pending' && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 font-medium">
                          <Clock className="w-3 h-3" />
                          待審核
                        </span>
                      )}
                      {u.status === 'disabled' && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 font-medium">
                          <UserX className="w-3 h-3" />
                          已停用
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-500">
                      {u.created_at ? new Date(u.created_at).toLocaleString('zh-TW') : '-'}
                    </td>
                    <td className="px-4 py-3 text-right space-x-2 whitespace-nowrap">
                      {u.status !== 'active' && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleUpdateStatus(u.id, 'active')}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-xs font-medium hover:bg-emerald-700 disabled:opacity-40"
                        >
                          <UserCheck className="w-3.5 h-3.5" />
                          核准啟用
                        </button>
                      )}
                      {u.status !== 'disabled' && !isSelf && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleUpdateStatus(u.id, 'disabled')}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-600 text-white text-xs font-medium hover:bg-rose-700 disabled:opacity-40"
                        >
                          <UserX className="w-3.5 h-3.5" />
                          停用帳號
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
