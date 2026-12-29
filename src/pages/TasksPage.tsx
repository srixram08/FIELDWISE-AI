import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, GitBranch, Plus, Search, X } from 'lucide-react';
import { AppShell } from '../components/AppShell.tsx';
import { StatusIndicator } from '../components/StatusIndicator.tsx';
import { useApp } from '../context/AppContext.tsx';
import type { SupportedLanguage, WorkflowStatus } from '../shared/types.ts';

export function TasksPage() {
  const { tasks, taskPacks, createTask, user } = useApp();
  const navigate = useNavigate();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | WorkflowStatus>('ALL');
  const [showCreate, setShowCreate] = useState(false);

  const [selectedPackId, setSelectedPackId] = useState(taskPacks[0]?.id || 'pack-fw-ins-001');
  const [equipmentTag, setEquipmentTag] = useState('FW-508B');
  const [facilityLocation, setFacilityLocation] = useState(user?.facility || 'Bay 4 · North Line');
  const [language, setLanguage] = useState<SupportedLanguage>(user?.language || 'en-US');
  const [formError, setFormError] = useState('');

  const filtered = tasks.filter((t) => {
    const matchesStatus = statusFilter === 'ALL' || t.workflowStatus === statusFilter;
    const q = search.trim().toLowerCase();
    const matchesQuery =
      !q ||
      t.id.toLowerCase().includes(q) ||
      t.equipmentTag.toLowerCase().includes(q) ||
      t.title.toLowerCase().includes(q) ||
      t.workerName.toLowerCase().includes(q);
    return matchesStatus && matchesQuery;
  });

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!equipmentTag.trim()) {
      setFormError('Equipment identifier is required.');
      return;
    }
    setFormError('');
    const created = createTask({
      taskPackId: selectedPackId,
      equipmentTag,
      facilityLocation,
      language,
    });
    setShowCreate(false);
    navigate(`/tasks/${created.id}`);
  };

  return (
    <AppShell
      title="Field Tasks"
      breadcrumb="FIELDWISE AI / Assigned Inspections"
      actions={
        <button
          type="button"
          onClick={() => setShowCreate(true)}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[#EA580C] rounded-md hover:bg-[#D94E07] transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Start Inspection</span>
        </button>
      }
    >
      {/* Create Panel */}
      {showCreate && (
        <div className="mb-6 bg-white border border-[#CFD4DC] rounded-lg p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-semibold text-[#14181D]">New Guided Inspection Session</h2>
            <button
              type="button"
              onClick={() => setShowCreate(false)}
              className="p-1 text-[#636C78] hover:text-[#14181D]"
              aria-label="Close form"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <form onSubmit={handleCreate} className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label htmlFor="pack-select" className="block text-xs font-medium text-[#2F353D] mb-1">
                Approved Task Pack
              </label>
              <select
                id="pack-select"
                value={selectedPackId}
                onChange={(e) => setSelectedPackId(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-[#CFD4DC] rounded-md bg-white focus:outline-none focus:ring-1 focus:ring-[#EA580C]"
              >
                {taskPacks.filter((p) => p.active).map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.code} v{p.version} — {p.title}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="equip-tag" className="block text-xs font-medium text-[#2F353D] mb-1">
                Equipment ID
              </label>
              <input
                id="equip-tag"
                value={equipmentTag}
                onChange={(e) => setEquipmentTag(e.target.value)}
                placeholder="e.g., FW-508B"
                className="w-full px-3 py-2 text-sm font-mono border border-[#CFD4DC] rounded-md focus:outline-none focus:ring-1 focus:ring-[#EA580C]"
              />
            </div>
            <div>
              <label htmlFor="facility-loc" className="block text-xs font-medium text-[#2F353D] mb-1">
                Facility Location
              </label>
              <input
                id="facility-loc"
                value={facilityLocation}
                onChange={(e) => setFacilityLocation(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-[#CFD4DC] rounded-md focus:outline-none focus:ring-1 focus:ring-[#EA580C]"
              />
            </div>
            <div>
              <label htmlFor="lang-select" className="block text-xs font-medium text-[#2F353D] mb-1">
                Session Language
              </label>
              <select
                id="lang-select"
                value={language}
                onChange={(e) => setLanguage(e.target.value as SupportedLanguage)}
                className="w-full px-3 py-2 text-sm border border-[#CFD4DC] rounded-md bg-white focus:outline-none focus:ring-1 focus:ring-[#EA580C]"
              >
                <option value="en-US">English</option>
                <option value="ta-IN">Tamil</option>
                <option value="hi-IN">Hindi</option>
                <option value="ta-en">Tamil-English (Code-Mixed)</option>
                <option value="hi-en">Hindi-English (Code-Mixed)</option>
              </select>
            </div>
            {formError && <p className="sm:col-span-2 lg:col-span-4 text-xs text-red-700">{formError}</p>}
            <div className="sm:col-span-2 lg:col-span-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="px-4 py-2 text-xs font-medium text-[#464E59] bg-white border border-[#CFD4DC] rounded-md hover:bg-[#EEF0F2]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-medium text-white bg-[#14181D] rounded-md hover:bg-[#2F353D]"
              >
                Create & Launch Workspace
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Search & Segmented Filters */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 mb-5">
        <div className="relative max-w-sm w-full">
          <Search className="w-4 h-4 text-[#8C95A2] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by task ID, unit, or worker…"
            className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-[#E2E5E9] rounded-md focus:outline-none focus:ring-1 focus:ring-[#EA580C]"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1 p-1 bg-[#EEF0F2] rounded-md">
          {(
            [
              ['ALL', 'All'],
              ['INCOMPLETE', 'Incomplete'],
              ['AWAITING_EVIDENCE', 'Awaiting Evidence'],
              ['REVIEW_REQUIRED', 'Review Required'],
              ['READY_FOR_EXPERT_REVIEW', 'Ready for Review'],
            ] as const
          ).map(([val, label]) => (
            <button
              key={val}
              type="button"
              onClick={() => setStatusFilter(val)}
              className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                statusFilter === val
                  ? 'bg-white text-[#14181D] shadow-xs'
                  : 'text-[#636C78] hover:text-[#14181D]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Task List Table */}
      <div className="bg-white border border-[#E2E5E9] rounded-lg overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm font-medium text-[#14181D]">No inspection tasks match your filters.</p>
            <p className="mt-1 text-xs text-[#636C78]">Start a new inspection or clear the search filter.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E2E5E9] bg-[#FAFAFB] text-[11px] font-medium text-[#636C78]">
                  <th className="py-2.5 px-4">Task & Equipment</th>
                  <th className="py-2.5 px-4">Pack Version</th>
                  <th className="py-2.5 px-4">Worker / Language</th>
                  <th className="py-2.5 px-4">Checklist Progress</th>
                  <th className="py-2.5 px-4">Challenges / Conflicts</th>
                  <th className="py-2.5 px-4">Workflow Status</th>
                  <th className="py-2.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF0F2] text-sm">
                {filtered.map((task) => {
                  const supported = task.evaluations.filter((e) => e.status === 'SUPPORTED').length;
                  const total = task.evaluations.length;
                  const openCh = task.challenges.filter((c) => c.status === 'OPEN').length;
                  const conflicts = task.contradictions.filter((c) => c.status !== 'RESOLVED_BY_REVIEWER').length;
                  return (
                    <tr key={task.id} className="hover:bg-[#FAFAFB]">
                      <td className="py-3.5 px-4">
                        <div className="font-medium text-[#14181D]">{task.equipmentTag}</div>
                        <div className="text-xs text-[#636C78] font-mono">
                          {task.id} · {task.dataOrigin}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-xs font-mono text-[#464E59] whitespace-nowrap">
                        {task.taskCode} v{task.taskPackVersion}
                      </td>
                      <td className="py-3.5 px-4 text-xs text-[#464E59]">
                        <div>{task.workerName}</div>
                        <div className="font-mono text-[#8C95A2]">{task.language}</div>
                      </td>
                      <td className="py-3.5 px-4 text-xs font-mono text-[#2F353D] tabular-nums whitespace-nowrap">
                        {supported} / {total} supported
                      </td>
                      <td className="py-3.5 px-4 text-xs font-mono tabular-nums whitespace-nowrap">
                        <span className={openCh > 0 ? 'text-[#D94E07]' : 'text-[#8C95A2]'}>{openCh} open</span>
                        <span className="mx-1.5 text-[#CFD4DC]">·</span>
                        <span className={conflicts > 0 ? 'text-red-700' : 'text-[#8C95A2]'}>{conflicts} conflict</span>
                      </td>
                      <td className="py-3.5 px-4">
                        <StatusIndicator status={task.workflowStatus} compact />
                      </td>
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-3">
                          <Link
                            to={`/evidence-graph/${task.id}`}
                            className="inline-flex items-center gap-1 text-xs text-[#636C78] hover:text-[#14181D]"
                            title="Open evidence dependency graph"
                          >
                            <GitBranch className="w-3.5 h-3.5" />
                            <span className="hidden xl:inline">Graph</span>
                          </Link>
                          <Link
                            to={`/tasks/${task.id}`}
                            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-white bg-[#14181D] rounded hover:bg-[#2F353D]"
                          >
                            <span>Inspect</span>
                            <ArrowRight className="w-3 h-3" />
                          </Link>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </AppShell>
  );
}
