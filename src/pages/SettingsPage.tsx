import React, { useState } from 'react';
import { RotateCcw, Save } from 'lucide-react';
import { AppShell } from '../components/AppShell.tsx';
import { useApp } from '../context/AppContext.tsx';
import type { SupportedLanguage, UserRole } from '../shared/types.ts';

export function SettingsPage() {
  const { user, isDemoMode, switchDemoRole, updateUserProfile, auditLogs, resetDemoData } = useApp();
  const [displayName, setDisplayName] = useState(user?.displayName || '');
  const [facility, setFacility] = useState(user?.facility || '');
  const [language, setLanguage] = useState<SupportedLanguage>(user?.language || 'en-US');
  const [notifications, setNotifications] = useState(Boolean(user?.notificationsEnabled));
  const [savedMsg, setSavedMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await updateUserProfile({
      displayName: displayName.trim() || user?.displayName,
      facility: facility.trim() || user?.facility,
      language,
      notificationsEnabled: notifications,
    });
    if (res.ok) {
      setSavedMsg({ kind: 'ok', text: 'Profile preferences saved.' });
      setTimeout(() => setSavedMsg(null), 3000);
    } else {
      setSavedMsg({ kind: 'err', text: res.error || 'Could not save preferences.' });
    }
  };

  return (
    <AppShell
      title="Settings & Access Control"
      breadcrumb="FIELDWISE AI / Profile, Permissions, Audit Trail & Retention"
    >
      <div className="grid lg:grid-cols-12 gap-6 items-start">
        {/* Profile Form */}
        <section className="lg:col-span-6 bg-white border border-[#E2E5E9] rounded-lg p-6">
          <h2 className="text-sm font-semibold text-[#14181D] mb-4">User Profile & Language Preferences</h2>
          <form onSubmit={handleSave} className="space-y-4 text-sm">
            <div>
              <label className="block text-xs font-medium text-[#2F353D] mb-1">Display Name</label>
              <input value={displayName} onChange={(e) => setDisplayName(e.target.value)} className="w-full px-3 py-2 border border-[#CFD4DC] rounded-md text-sm" />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#2F353D] mb-1">Facility / Site</label>
              <input value={facility} onChange={(e) => setFacility(e.target.value)} className="w-full px-3 py-2 border border-[#CFD4DC] rounded-md text-sm" />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#2F353D] mb-1">Preferred Inspection Language</label>
              <select value={language} onChange={(e) => setLanguage(e.target.value as SupportedLanguage)} className="w-full px-3 py-2 border border-[#CFD4DC] rounded-md bg-white text-sm">
                <option value="en-US">English</option>
                <option value="ta-IN">Tamil</option>
                <option value="hi-IN">Hindi</option>
                <option value="ta-en">Tamil-English (Code-Mixed)</option>
                <option value="hi-en">Hindi-English (Code-Mixed)</option>
              </select>
            </div>
            <label className="flex items-center gap-2 text-xs text-[#464E59]">
              <input type="checkbox" checked={notifications} onChange={(e) => setNotifications(e.target.checked)} className="rounded" />
              <span>Notify when evidence challenges or cross-modal conflicts are raised</span>
            </label>
            {savedMsg && (
              <p className={`text-xs font-medium ${savedMsg.kind === 'err' ? 'text-red-700' : 'text-emerald-700'}`}>
                {savedMsg.text}
              </p>
            )}
            <button type="submit" className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#14181D] rounded-md hover:bg-[#2F353D]">
              <Save className="w-3.5 h-3.5" />
              <span>Save Preferences</span>
            </button>
          </form>
        </section>

        {/* RBAC Matrix & Data Retention */}
        <section className="lg:col-span-6 space-y-6">
          <div className="bg-white border border-[#E2E5E9] rounded-lg p-6">
            <h2 className="text-sm font-semibold text-[#14181D] mb-3">Role-Based Access Control</h2>
            <p className="text-xs text-[#464E59] mb-4">
              Active session role: <strong className="font-mono text-[#14181D]">{user?.role || 'guest'}</strong> ({isDemoMode ? 'Demo Mode' : 'Authenticated'}).
            </p>
            {isDemoMode && (
              <div className="mb-4 flex flex-wrap gap-2">
                {(['worker', 'supervisor', 'reviewer', 'admin'] as UserRole[]).map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => switchDemoRole(r)}
                    className={`px-3 py-1.5 text-xs font-medium rounded border capitalize ${
                      user?.role === r
                        ? 'bg-[#FFF7ED] border-[#EA580C] text-[#9A3412]'
                        : 'bg-white border-[#CFD4DC] text-[#464E59]'
                    }`}
                  >
                    {r}
                  </button>
                ))}
              </div>
            )}
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-[#E2E5E9] text-[#636C78]">
                  <th className="py-2">Capability</th>
                  <th className="py-2">Worker</th>
                  <th className="py-2">Reviewer</th>
                  <th className="py-2">Admin</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF0F2] text-[#2F353D]">
                <tr><td className="py-2">Submit voice & evidence</td><td>Yes</td><td>Yes</td><td>Yes</td></tr>
                <tr><td className="py-2">Generate PDF dossier</td><td>Yes</td><td>Yes</td><td>Yes</td></tr>
                <tr><td className="py-2">Resolve/maintain challenges</td><td>No</td><td>Yes</td><td>Yes</td></tr>
                <tr><td className="py-2">Create/version task packs</td><td>No</td><td>No</td><td>Yes</td></tr>
              </tbody>
            </table>
          </div>

          <div className="bg-white border border-[#E2E5E9] rounded-lg p-6">
            <h2 className="text-sm font-semibold text-[#14181D] mb-2">Data Retention Controls</h2>
            <p className="text-xs text-[#464E59] mb-4">
              Reset fictional demonstration data to its original preloaded state. Live Google-authenticated records stored in Firestore remain untouched.
            </p>
            <button
              type="button"
              onClick={resetDemoData}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#9A3412] bg-[#FFF7ED] border border-[#FED7AA] rounded-md hover:bg-[#FFEDD5]"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset Local Demo Workspace</span>
            </button>
          </div>
        </section>

        {/* Audit Log */}
        <section className="lg:col-span-12 bg-white border border-[#E2E5E9] rounded-lg overflow-hidden">
          <div className="px-5 py-4 border-b border-[#E2E5E9] bg-[#FAFAFB] text-sm font-semibold text-[#14181D]">
            Operational Audit Log ({auditLogs.length} events)
          </div>
          <div className="overflow-x-auto max-h-96">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#E2E5E9] bg-[#FAFAFB] text-[#636C78]">
                  <th className="py-2 px-4">Timestamp</th>
                  <th className="py-2 px-4">Actor</th>
                  <th className="py-2 px-4">Action</th>
                  <th className="py-2 px-4">Details</th>
                  <th className="py-2 px-4">Origin</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF0F2]">
                {auditLogs.map((log) => (
                  <tr key={log.id}>
                    <td className="py-2.5 px-4 font-mono text-[#636C78] whitespace-nowrap tabular-nums">{new Date(log.timestamp).toLocaleString()}</td>
                    <td className="py-2.5 px-4 whitespace-nowrap text-[#14181D]">{log.actorName} ({log.actorRole})</td>
                    <td className="py-2.5 px-4 font-mono text-[#2F353D] whitespace-nowrap">{log.action}</td>
                    <td className="py-2.5 px-4 text-[#464E59]">{log.details}</td>
                    <td className="py-2.5 px-4 font-mono text-[#636C78]">{log.dataOrigin}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </AppShell>
  );
}
