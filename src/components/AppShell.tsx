import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  BarChart3,
  ClipboardCheck,
  FileCheck2,
  FlaskConical,
  FolderOpen,
  GitBranch,
  Layers,
  LayoutDashboard,
  LogOut,
  Menu,
  Settings,
  ShieldCheck,
  WifiOff,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import type { UserRole } from '../shared/types.ts';

interface AppShellProps {
  title: string;
  breadcrumb?: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
}

const BASE_NAV_ITEMS = [
  { to: '/dashboard', label: 'Command Center', icon: LayoutDashboard },
  { to: '/tasks', label: 'Field Tasks', icon: ClipboardCheck },
  { to: '/evidence', label: 'Evidence Library', icon: FolderOpen },
  { to: '/evidence-graph', label: 'Evidence Graph', icon: GitBranch, matchPrefix: '/evidence-graph' },
  { to: '/dossiers', label: 'Quality Dossiers', icon: FileCheck2 },
  { to: '/review', label: 'Reviewer Workspace', icon: ShieldCheck },
  { to: '/task-packs', label: 'Task Packs', icon: Layers },
  { to: '/analytics', label: 'Analytics', icon: BarChart3 },
  { to: '/demo-lab', label: 'Demo Stress Lab', icon: FlaskConical },
  { to: '/settings', label: 'Settings', icon: Settings },
];

export function AppShell({ title, breadcrumb, actions, children }: AppShellProps) {
  const location = useLocation();
  const navigate = useNavigate();
  const {
    user,
    tasks,
    isDemoMode,
    syncError,
    clearSyncError,
    isOnline,
    offlineQueueCount,
    syncingOfflineQueue,
    syncOfflineQueue,
    switchDemoRole,
    logout,
  } = useApp();
  const [mobileOpen, setMobileOpen] = useState(false);

  const defaultGraphTaskId = tasks.find((t) => t.id === 'TASK-2026-101')?.id || tasks[0]?.id;
  const navItems = BASE_NAV_ITEMS.map((item) =>
    item.matchPrefix === '/evidence-graph'
      ? { ...item, to: defaultGraphTaskId ? `/evidence-graph/${defaultGraphTaskId}` : '/tasks' }
      : item
  );

  const handleLogout = async () => {
    await logout();
    navigate('/');
  };

  const sidebarContent = (
    <div className="flex flex-col h-full bg-[#14181D] text-slate-200">
      <div className="px-5 py-5 border-b border-white/10 flex items-center justify-between">
        <Link to="/dashboard" className="text-base font-bold tracking-tight text-white whitespace-nowrap">
          FIELDWISE <span className="text-[#EA580C]">AI</span>
        </Link>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="lg:hidden p-1.5 text-slate-400 hover:text-white"
          aria-label="Close navigation menu"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto py-3 px-3 space-y-0.5">
        {navItems.map((item) => {
          const isActive = item.matchPrefix
            ? location.pathname.startsWith(item.matchPrefix)
            : location.pathname === item.to || location.pathname.startsWith(item.to + '/');
          const Icon = item.icon;
          return (
            <Link
              key={item.to}
              to={item.to}
              onClick={() => setMobileOpen(false)}
              className={`flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-md transition-colors whitespace-nowrap ${
                isActive
                  ? 'bg-[#EA580C] text-white'
                  : 'text-slate-300 hover:bg-white/8 hover:text-white'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span className="truncate">{item.label}</span>
            </Link>
          );
        })}
      </nav>

      <div className="p-4 border-t border-white/10 space-y-3">
        {user && (
          <div className="text-xs">
            <div className="font-medium text-white truncate">{user.displayName}</div>
            <div className="text-slate-400 font-mono truncate mt-0.5">
              {user.role} {isDemoMode ? '· DEMO' : '· LIVE'}
            </div>
          </div>
        )}

        {isDemoMode && (
          <div className="space-y-1">
            <label htmlFor="demo-role-select" className="block text-[11px] text-slate-400">
              Preview role permissions
            </label>
            <select
              id="demo-role-select"
              value={user?.role || 'worker'}
              onChange={(e) => switchDemoRole(e.target.value as UserRole)}
              className="w-full bg-[#1E2329] border border-white/15 rounded px-2.5 py-1.5 text-xs text-white focus:outline-none focus:ring-1 focus:ring-[#EA580C]"
            >
              <option value="worker">Frontline Worker</option>
              <option value="supervisor">Supervisor</option>
              <option value="reviewer">Expert Reviewer</option>
              <option value="admin">Administrator</option>
            </select>
          </div>
        )}

        <button
          type="button"
          onClick={handleLogout}
          className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-slate-300 border border-white/15 rounded-md hover:bg-white/10 hover:text-white transition-colors"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>Sign Out</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#F6F7F8]">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 z-30">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-black/50" onClick={() => setMobileOpen(false)} />
          <div className="relative w-64 max-w-[80vw] h-full z-10">{sidebarContent}</div>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        <header className="sticky top-0 z-20 bg-white border-b border-[#E2E5E9] px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 -ml-2 text-slate-600 hover:text-slate-900"
              aria-label="Open navigation menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              {breadcrumb && (
                <div className="text-[11px] text-[#636C78] font-mono truncate">{breadcrumb}</div>
              )}
              <h1 className="text-base sm:text-lg font-semibold text-[#14181D] truncate">{title}</h1>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            {actions}
          </div>
        </header>

        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6 max-w-[1440px] w-full mx-auto">
          {(!isOnline || offlineQueueCount > 0) && (
            <div className="mb-4 px-4 py-2.5 bg-amber-50 border border-amber-200 rounded-md text-xs text-amber-900 flex flex-wrap items-center justify-between gap-3">
              <span className="inline-flex items-center gap-2">
                <WifiOff className="w-3.5 h-3.5 shrink-0 text-amber-700" />
                <span>
                  {!isOnline ? 'Offline mode active.' : 'Connection restored.'}{' '}
                  {offlineQueueCount > 0
                    ? `${offlineQueueCount} queued field capture${offlineQueueCount === 1 ? '' : 's'} preserved locally.`
                    : 'New captures will queue locally until reconnected.'}
                </span>
              </span>
              {isOnline && offlineQueueCount > 0 && (
                <button
                  type="button"
                  disabled={syncingOfflineQueue}
                  onClick={() => void syncOfflineQueue()}
                  className="px-2.5 py-1 bg-amber-900 text-white rounded text-[11px] font-medium hover:bg-amber-800 disabled:opacity-60 whitespace-nowrap"
                >
                  {syncingOfflineQueue ? 'Syncing…' : 'Sync Queue'}
                </button>
              )}
            </div>
          )}
          {syncError && (
            <div className="mb-4 px-4 py-2.5 bg-red-50 border border-red-200 rounded-md text-xs text-red-800 flex items-center justify-between gap-3">
              <span>{syncError}</span>
              <button
                type="button"
                onClick={clearSyncError}
                className="text-red-700 hover:text-red-900 font-medium whitespace-nowrap shrink-0"
              >
                Dismiss
              </button>
            </div>
          )}
          {children}
        </main>
      </div>
    </div>
  );
}
