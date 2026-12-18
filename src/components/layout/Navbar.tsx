import React from 'react';
import { FlaskConical, ShieldCheck, ChevronRight, Home, LogOut, Users } from 'lucide-react';
import { ToolMetadata } from '../../config/toolsRegistry';
import { AuthUser } from '../../types/auth';

interface NavbarProps {
  currentTool: ToolMetadata | null;
  user: AuthUser;
  onNavigateHome: () => void;
  onOpenAdmin: () => void;
  onLogout: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  currentTool,
  user,
  onNavigateHome,
  onOpenAdmin,
  onLogout,
}) => {
  return (
    <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200 shadow-sm">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
        {/* Brand / Logo */}
        <div className="flex items-center space-x-3">
          <button
            onClick={onNavigateHome}
            className="flex items-center space-x-2.5 text-slate-800 hover:text-teal-700 transition group text-left"
          >
            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-teal-600 to-emerald-500 flex items-center justify-center text-white shadow-md shadow-teal-500/20 group-hover:scale-105 transition-transform">
              <FlaskConical className="w-5 h-5" />
            </div>
            <div>
              <div className="font-bold text-lg leading-tight flex items-center space-x-1.5">
                <span>我的實驗室工具箱</span>
                <span className="text-xs px-1.5 py-0.5 rounded bg-teal-100 text-teal-850 font-medium">
                  Lab v1.0
                </span>
              </div>
              <div className="text-xs text-slate-500 font-medium">
                水質檢驗與環境分析專用
              </div>
            </div>
          </button>

          {/* Breadcrumb if inside tool */}
          {currentTool && (
            <div className="hidden sm:flex items-center text-sm text-slate-400 space-x-2 ml-4 pl-4 border-l border-slate-200">
              <button
                onClick={onNavigateHome}
                className="hover:text-slate-700 flex items-center space-x-1"
              >
                <Home className="w-3.5 h-3.5" />
                <span>工具目錄</span>
              </button>
              <ChevronRight className="w-4 h-4 text-slate-300" />
              <span className="font-semibold text-slate-800">{currentTool.name}</span>
            </div>
          )}
        </div>

        {/* Right Status & User Actions */}
        <div className="flex items-center space-x-2.5">
          <div className="hidden lg:inline-flex items-center space-x-1.5 px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium">
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
            <span>100% 本機端純運算</span>
          </div>

          <span className="hidden sm:inline-block text-xs font-medium text-slate-600 px-2">
            {user.name}
            {user.role === 'admin' && (
              <span className="ml-1.5 px-1.5 py-0.5 rounded bg-indigo-100 text-indigo-800 text-[10px] font-semibold">
                管理員
              </span>
            )}
          </span>

          {user.role === 'admin' && (
            <button
              type="button"
              onClick={onOpenAdmin}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-semibold transition"
            >
              <Users className="w-3.5 h-3.5" />
              帳號管理
            </button>
          )}

          <button
            type="button"
            onClick={onLogout}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-medium transition"
          >
            <LogOut className="w-3.5 h-3.5" />
            登出
          </button>
        </div>
      </div>
    </header>
  );
};
