import { useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AppShell } from '../components/AppShell.tsx';
import { useApp } from '../context/AppContext.tsx';

export function AnalyticsPage() {
  const { tasks } = useApp();
  const [originFilter, setOriginFilter] = useState<'ALL' | 'SIMULATED' | 'LIVE'>('ALL');
  const [workerFilter, setWorkerFilter] = useState('ALL');

  const workers = Array.from(new Set(tasks.map((t) => t.workerName)));

  const filtered = tasks.filter((t) => {
    const matchOrigin = originFilter === 'ALL' || t.dataOrigin === originFilter;
    const matchWorker = workerFilter === 'ALL' || t.workerName === workerFilter;
    return matchOrigin && matchWorker;
  });

  const totalEvidence = filtered.reduce((s, t) => s + t.evidence.length, 0);
  const retakes = filtered.reduce((s, t) => s + t.evidence.filter((e) => !e.isActive).length, 0);
  const missingReqs = filtered.reduce(
    (s, t) => s + t.evaluations.filter((e) => e.status === 'MISSING').length,
    0
  );
  const contradictions = filtered.reduce((s, t) => s + t.contradictions.length, 0);
  const escalations = filtered.filter((t) => t.workflowStatus === 'REVIEW_REQUIRED').length;

  const issueBreakdown = [
    { name: 'Missing Req', count: missingReqs },
    { name: 'Image Retakes', count: retakes },
    { name: 'Open Challenges', count: filtered.reduce((s, t) => s + t.challenges.filter((c) => c.status === 'OPEN').length, 0) },
    { name: 'Contradictions', count: contradictions },
    { name: 'Escalations', count: escalations },
  ];

  const byRequirement = ['R01', 'R02', 'R03', 'R04', 'R05'].map((reqId) => ({
    req: reqId,
    supported: filtered.reduce(
      (s, t) => s + (t.evaluations.some((e) => e.requirementId === reqId && e.status === 'SUPPORTED') ? 1 : 0),
      0
    ),
    flagged: filtered.reduce(
      (s, t) =>
        s +
        (t.evaluations.some(
          (e) =>
            e.requirementId === reqId &&
            (e.status === 'MISSING' || e.status === 'UNCLEAR' || e.status === 'CONTRADICTORY' || e.status === 'REQUIRES_EXPERT_REVIEW')
        )
          ? 1
          : 0),
      0
    ),
  }));

  return (
    <AppShell
      title="Operational Analytics"
      breadcrumb="FIELDWISE AI / Verification Performance & Issue Frequencies"
    >
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-[#EEF0F2] rounded-md">
          {(['ALL', 'SIMULATED', 'LIVE'] as const).map((o) => (
            <button
              key={o}
              type="button"
              onClick={() => setOriginFilter(o)}
              className={`px-3 py-1.5 text-xs font-medium rounded ${
                originFilter === o ? 'bg-white text-[#14181D] shadow-xs' : 'text-[#636C78]'
              }`}
            >
              {o === 'ALL' ? 'All Data' : o}
            </button>
          ))}
        </div>

        <select
          aria-label="Filter by worker"
          value={workerFilter}
          onChange={(e) => setWorkerFilter(e.target.value)}
          className="px-3 py-1.5 text-xs bg-white border border-[#CFD4DC] rounded-md"
        >
          <option value="ALL">All Workers</option>
          {workers.map((w) => (
            <option key={w} value={w}>{w}</option>
          ))}
        </select>
      </div>

      <section className="grid grid-cols-2 lg:grid-cols-5 gap-4 mb-6">
        {[
          { label: 'Total Inspections', value: filtered.length },
          { label: 'Evidence Submitted', value: totalEvidence },
          { label: 'Image Retake Count', value: retakes },
          { label: 'Contradiction Count', value: contradictions },
          {
            label: 'Escalation Rate',
            value: filtered.length > 0 ? `${Math.round((escalations / filtered.length) * 100)}%` : '0%',
          },
        ].map((kpi) => (
          <div key={kpi.label} className="bg-white border border-[#E2E5E9] rounded-lg p-4">
            <div className="text-xs text-[#636C78]">{kpi.label}</div>
            <div className="mt-2 text-2xl font-mono font-semibold text-[#14181D] tabular-nums">{kpi.value}</div>
          </div>
        ))}
      </section>

      <section className="grid lg:grid-cols-2 gap-6">
        <div className="bg-white border border-[#E2E5E9] rounded-lg p-5">
          <h2 className="text-sm font-semibold text-[#14181D] mb-4">Unresolved Issue Frequency</h2>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={issueBreakdown} margin={{ top: 8, right: 16, left: -12, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E5E9" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#464E59' }} axisLine={{ stroke: '#E2E5E9' }} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#636C78' }} axisLine={false} tickLine={false} />
                <Tooltip />
                <Bar dataKey="count" fill="#EA580C" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white border border-[#E2E5E9] rounded-lg p-5">
          <h2 className="text-sm font-semibold text-[#14181D] mb-4">Checklist Outcome by Requirement</h2>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={byRequirement} margin={{ top: 8, right: 16, left: -12, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E5E9" vertical={false} />
                <XAxis dataKey="req" tick={{ fontSize: 12, fill: '#464E59' }} axisLine={{ stroke: '#E2E5E9' }} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#636C78' }} axisLine={false} tickLine={false} />
                <Tooltip />
                <Bar dataKey="supported" name="Supported" fill="#16A34A" radius={[4, 4, 0, 0]} />
                <Bar dataKey="flagged" name="Flagged / Missing" fill="#DC2626" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </section>

      <p className="mt-4 text-xs text-[#636C78]">
        All metrics are computed directly from active application records (labelled <span className="font-mono">SIMULATED</span> for demo sessions and <span className="font-mono">LIVE</span> for real authenticated inspections).
      </p>
    </AppShell>
  );
}
