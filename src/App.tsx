import React, { useState, useEffect } from 'react';
import { Navbar } from './components/layout/Navbar';
import { Footer } from './components/layout/Footer';
import { LabAssistantWidget } from './components/assistant/LabAssistantWidget';
import { HomePage } from './pages/HomePage';
import { AuthPage } from './pages/AuthPage';
import { AdminUsersPage } from './pages/AdminUsersPage';
import { LcMsCalibrationTool } from './tools/lc-ms-calibration/LcMsCalibrationTool';
import { UnitsTool } from './tools/units/UnitsTool';
import { BatchMergerTool } from './tools/merge/BatchMergerTool';
import { TeqCalculatorTool } from './tools/teq/TeqCalculatorTool';
import { QcChartTool } from './tools/qc/QcChartTool';
import { TOOLS_REGISTRY, ToolMetadata } from './config/toolsRegistry';
import { AuthUser } from './types/auth';

export const App: React.FC = () => {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [authChecking, setAuthChecking] = useState<boolean>(true);
  const [currentToolId, setCurrentToolId] = useState<string | null>(() => {
    // 支援直接透過 hash 進入工具，如 #lc-ms-calibration、#units、#batch-summary、#admin
    let hash = window.location.hash.replace('#', '');
    if (hash === 'merge') hash = 'batch-summary';
    if (hash === 'admin') return 'admin';
    return hash && TOOLS_REGISTRY.some(t => t.id === hash) ? hash : null;
  });

  useEffect(() => {
    let active = true;
    fetch('/api/auth/me')
      .then(async res => (res.ok ? res.json() : { user: null }))
      .then(data => {
        if (active) setUser(data.user || null);
      })
      .catch(() => {
        if (active) setUser(null);
      })
      .finally(() => {
        if (active) setAuthChecking(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const handleHashChange = () => {
      let hash = window.location.hash.replace('#', '');
      if (hash === 'merge') hash = 'batch-summary';
      if (hash === 'admin') {
        setCurrentToolId('admin');
      } else if (hash && TOOLS_REGISTRY.some(t => t.id === hash)) {
        setCurrentToolId(hash);
      } else {
        setCurrentToolId(null);
      }
    };

    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  const handleSelectTool = (toolId: string) => {
    window.location.hash = toolId;
    setCurrentToolId(toolId);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleNavigateHome = () => {
    window.location.hash = '';
    setCurrentToolId(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenAdmin = () => {
    window.location.hash = 'admin';
    setCurrentToolId('admin');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleLogout = async () => {
    await fetch('/api/auth/logout', { method: 'POST' }).catch(() => {});
    setUser(null);
    window.location.hash = '';
    setCurrentToolId(null);
  };

  if (authChecking) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 text-slate-500 text-sm">
        正在確認登入狀態...
      </div>
    );
  }

  if (!user) {
    return <AuthPage onLoginSuccess={setUser} />;
  }

  const currentTool: ToolMetadata | null =
    TOOLS_REGISTRY.find(t => t.id === currentToolId) || null;

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 font-sans selection:bg-teal-500 selection:text-white">
      {/* Navbar */}
      <Navbar
        currentTool={currentTool}
        user={user}
        onNavigateHome={handleNavigateHome}
        onOpenAdmin={handleOpenAdmin}
        onLogout={handleLogout}
      />

      {/* Main Container */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6">
        {currentToolId === 'admin' && user.role === 'admin' ? (
          <AdminUsersPage currentUser={user} />
        ) : !currentToolId || currentToolId === 'admin' ? (
          <HomePage onSelectTool={handleSelectTool} />
        ) : currentToolId === 'units' ? (
          <UnitsTool />
        ) : currentToolId === 'batch-summary' || currentToolId === 'merge' ? (
          <BatchMergerTool />
        ) : currentToolId === 'lc-ms-calibration' ? (
          <LcMsCalibrationTool />
        ) : currentToolId === 'teq' ? (
          <TeqCalculatorTool />
        ) : currentToolId === 'qc' ? (
          <QcChartTool />
        ) : (
          <div className="text-center py-20 space-y-4">
            <h2 className="text-xl font-bold text-slate-700">此工具即將在後續週次推出！</h2>
            <button
              onClick={handleNavigateHome}
              className="px-4 py-2 bg-teal-600 text-white rounded-lg text-sm font-medium hover:bg-teal-700"
            >
              返回工具目錄
            </button>
          </div>
        )}
      </main>

      {/* Footer */}
      <Footer />

      {/* Lab Assistant Floating Widget */}
      <LabAssistantWidget currentToolId={currentToolId} />
    </div>
  );
};

export default App;
