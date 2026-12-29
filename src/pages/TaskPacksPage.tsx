import React, { useState } from 'react';
import { Lock, Plus, Power } from 'lucide-react';
import { AppShell } from '../components/AppShell.tsx';
import { useApp } from '../context/AppContext.tsx';
import type { TaskPack } from '../shared/types.ts';
import { DOSSIER_DISCLAIMER } from '../shared/verificationEngine.ts';

export function TaskPacksPage() {
  const { taskPacks, user, isDemoMode, switchDemoRole, saveTaskPack } = useApp();
  const [showNew, setShowNew] = useState(false);
  const [code, setCode] = useState('FW-INS-003');
  const [version, setVersion] = useState('1.0.0');
  const [title, setTitle] = useState('Conveyor Guard Visual Checklist');
  const [domain, setDomain] = useState('Material Handling (Fictional Demo)');
  const [feedback, setFeedback] = useState('');

  const isAdmin = user?.role === 'admin';

  const handleToggleActive = (pack: TaskPack) => {
    const res = saveTaskPack({
      ...pack,
      active: !pack.active,
      updatedAt: new Date().toISOString(),
    });
    if (!res.ok) setFeedback(res.error || 'Admin permission required.');
    else setFeedback(`Updated ${pack.code} active status.`);
  };

  const handleBumpVersion = (pack: TaskPack) => {
    const parts = pack.version.split('.').map(Number);
    const nextVersion = `${parts[0] || 1}.${(parts[1] || 0) + 1}.0`;
    const res = saveTaskPack({
      ...pack,
      version: nextVersion,
      updatedAt: new Date().toISOString(),
    });
    if (!res.ok) setFeedback(res.error || 'Admin permission required.');
    else setFeedback(`Published ${pack.code} v${nextVersion}. Completed tasks retain their original version.`);
  };

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const newPack: TaskPack = {
      id: `pack-${Date.now()}`,
      code: code.trim().toUpperCase(),
      version: version.trim() || '1.0.0',
      title: title.trim(),
      domain: domain.trim(),
      description: 'Organizer-configured fictional demonstration task pack.',
      disclaimer: DOSSIER_DISCLAIMER,
      active: true,
      isDemonstrationPack: true,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      requirements: taskPacks[0].requirements,
      validationRules: taskPacks[0].validationRules,
    };
    const res = saveTaskPack(newPack);
    if (!res.ok) {
      setFeedback(res.error || 'Admin role required.');
    } else {
      setShowNew(false);
      setFeedback(`Created task pack ${newPack.code} v${newPack.version}.`);
    }
  };

  return (
    <AppShell
      title="Task Pack Management"
      breadcrumb="FIELDWISE AI / Versioned Rules & Checklist Schemas"
      actions={
        <button
          type="button"
          disabled={!isAdmin}
          onClick={() => setShowNew((v) => !v)}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[#14181D] rounded-md hover:bg-[#2F353D] disabled:opacity-40"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>New Task Pack</span>
        </button>
      }
    >
      {!isAdmin && (
        <div className="mb-5 p-4 bg-[#FFF7ED] border border-[#FED7AA] rounded-lg flex flex-wrap items-center justify-between gap-3 text-xs text-[#9A3412]">
          <div className="flex items-center gap-2">
            <Lock className="w-4 h-4 shrink-0" />
            <span>
              Viewing task packs read-only as <strong>{user?.role}</strong>. Administrator role is required to create, version, or toggle packs.
            </span>
          </div>
          {isDemoMode && (
            <button
              type="button"
              onClick={() => switchDemoRole('admin')}
              className="px-3 py-1.5 font-medium text-white bg-[#EA580C] rounded hover:bg-[#D94E07]"
            >
              Switch Demo to Admin Role
            </button>
          )}
        </div>
      )}

      {feedback && (
        <div className="mb-5 px-4 py-2.5 bg-white border border-[#CFD4DC] rounded-md text-xs text-[#14181D]">
          {feedback}
        </div>
      )}

      {showNew && isAdmin && (
        <form onSubmit={handleCreate} className="mb-6 bg-white border border-[#CFD4DC] rounded-lg p-5 grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <input value={code} onChange={(e) => setCode(e.target.value)} placeholder="Code (e.g. FW-INS-003)" className="px-3 py-2 text-sm font-mono border border-[#CFD4DC] rounded-md" required />
          <input value={version} onChange={(e) => setVersion(e.target.value)} placeholder="Version" className="px-3 py-2 text-sm font-mono border border-[#CFD4DC] rounded-md" required />
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Task pack title" className="px-3 py-2 text-sm border border-[#CFD4DC] rounded-md" required />
          <input value={domain} onChange={(e) => setDomain(e.target.value)} placeholder="Domain" className="px-3 py-2 text-sm border border-[#CFD4DC] rounded-md" required />
          <div className="sm:col-span-2 lg:col-span-4 flex justify-end gap-2">
            <button type="button" onClick={() => setShowNew(false)} className="px-3 py-2 text-xs border border-[#CFD4DC] rounded-md">Cancel</button>
            <button type="submit" className="px-4 py-2 text-xs font-medium text-white bg-[#EA580C] rounded-md">Save Pack</button>
          </div>
        </form>
      )}

      <div className="space-y-5">
        {taskPacks.map((pack) => (
          <div key={pack.id} className="bg-white border border-[#E2E5E9] rounded-lg p-6">
            <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-[#EEF0F2]">
              <div>
                <div className="text-xs font-mono text-[#EA580C]">
                  {pack.code} · v{pack.version} · {pack.isDemonstrationPack ? 'FICTIONAL DEMO PACK' : 'CUSTOM'} · {pack.active ? 'ACTIVE' : 'INACTIVE'}
                </div>
                <h2 className="mt-1 text-lg font-semibold text-[#14181D]">{pack.title}</h2>
                <p className="mt-1 text-xs text-[#464E59] max-w-3xl">{pack.description}</p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={!isAdmin}
                  onClick={() => handleBumpVersion(pack)}
                  className="px-3 py-1.5 text-xs font-medium bg-white border border-[#CFD4DC] text-[#14181D] rounded hover:bg-[#EEF0F2] disabled:opacity-40"
                >
                  Publish New Version
                </button>
                <button
                  type="button"
                  disabled={!isAdmin}
                  onClick={() => handleToggleActive(pack)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium bg-[#14181D] text-white rounded hover:bg-[#2F353D] disabled:opacity-40"
                >
                  <Power className="w-3 h-3" />
                  <span>{pack.active ? 'Deactivate' : 'Activate'}</span>
                </button>
              </div>
            </div>

            <div className="mt-4 grid md:grid-cols-2 gap-6 text-xs">
              <div>
                <h3 className="font-semibold text-[#14181D] mb-2">Checklist Requirements ({pack.requirements.length})</h3>
                <ul className="space-y-1.5">
                  {pack.requirements.map((r) => (
                    <li key={r.id} className="text-[#464E59]">
                      <span className="font-mono font-semibold text-[#14181D]">{r.id}:</span> {r.title} ({r.requiredEvidenceTypes.join(', ')})
                    </li>
                  ))}
                </ul>
              </div>
              <div>
                <h3 className="font-semibold text-[#14181D] mb-2">Deterministic Validation Rules ({pack.validationRules.length})</h3>
                <ul className="space-y-1.5">
                  {pack.validationRules.map((vr) => (
                    <li key={vr.id} className="text-[#464E59]">
                      <span className="font-mono font-semibold text-[#D94E07]">{vr.id}:</span> {vr.label} — {vr.description}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        ))}
      </div>
    </AppShell>
  );
}
