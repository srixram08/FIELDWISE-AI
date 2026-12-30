import { Link, useNavigate } from 'react-router-dom';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowRight, FlaskConical, Plus } from 'lucide-react';
import { AppShell } from '../components/AppShell.tsx';
import { StatusIndicator } from '../components/StatusIndicator.tsx';
import { useApp } from '../context/AppContext.tsx';

export function DashboardPage() {
  const { tasks, dossiers, auditLogs, taskPacks, createTask, user, isDemoMode } = useApp();
  const navigate = useNavigate();

  const totalTasks = tasks.length;
  const completedReady = tasks.filter((t) => t.workflowStatus === 'READY_FOR_EXPERT_REVIEW').length;
  const pendingVerification = tasks.filter((t) => t.workflowStatus === 'AWAITING_EVIDENCE' || t.workflowStatus === 'INCOMPLETE').length;
  const openChallenges = tasks.reduce((sum, t) => sum + t.challenges.filter((c) => c.status === 'OPEN').length, 0);
  const contradictions = tasks.reduce((sum, t) => sum + t.contradictions.filter((c) => c.status !== 'RESOLVED_BY_REVIEWER').length, 0);
  const reviewRequired = tasks.filter((t) => t.workflowStatus === 'REVIEW_REQUIRED').length;

  const statusDistribution = [
    { name: 'Ready for Review', value: completedReady, color: '#16A34A' },
    { name: 'Awaiting Evidence', value: tasks.filter((t) => t.workflowStatus === 'AWAITING_EVIDENCE').length, color: '#D97706' },
    { name: 'Review Required', value: reviewRequired, color: '#DC2626' },
    { name: 'Incomplete', value: tasks.filter((t) => t.workflowStatus === 'INCOMPLETE').length, color: '#64748B' },
  ].filter((d) => d.value > 0);

  const allEvidence = tasks.flatMap((t) => t.evidence);
  const evidenceQuality = [
    {
      quality: 'Sharp / Clear',
      count: allEvidence.filter((e) => e.qualityAssessment.blurStatus === 'SHARP').length,
    },
    {
      quality: 'Blurred / Retake',
      count: allEvidence.filter((e) => e.qualityAssessment.blurStatus === 'BLURRED').length,
    },
    {
      quality: 'Unavailable',
      count: allEvidence.filter((e) => e.processingStatus === 'PROCESSING_UNAVAILABLE').length,
    },
  ];

  const handleQuickStart = () => {
    const newTask = createTask({
      taskPackId: taskPacks[0].id,
      equipmentTag: `FW-${Math.floor(500 + Math.random() * 400)}`,
      facilityLocation: user?.facility || 'Bay 4 · North Line',
      language: user?.language || 'en-US',
    });
    navigate(`/tasks/${newTask.id}`);
  };

  return (
    <AppShell
      title="Command Center"
      breadcrumb={`FIELDWISE AI / Operational Overview${isDemoMode ? ' (Demo Data)' : ''}`}
      actions={
        <>
          <Link
            to="/demo-lab"
            className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#2F353D] bg-white border border-[#CFD4DC] rounded-md hover:bg-[#EEF0F2] transition-colors whitespace-nowrap shrink-0"
          >
            <FlaskConical className="w-3.5 h-3.5" />
            <span>Stress Tests</span>
          </Link>
          <button
            type="button"
            onClick={handleQuickStart}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[#EA580C] rounded-md hover:bg-[#D94E07] transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New Inspection</span>
          </button>
        </>
      }
    >
      {/* Data origin notice */}
      {isDemoMode && (
        <div className="mb-5 px-4 py-2.5 bg-[#FFF7ED] border border-[#FED7AA] rounded-md text-xs text-[#9A3412] flex flex-wrap items-center justify-between gap-2">
          <span>
            Showing operational metrics derived from <strong className="font-mono">SIMULATED</strong> demonstration tasks and any new sessions you create.
          </span>
          <Link to="/tasks/TASK-2026-101" className="font-medium underline whitespace-nowrap">
            Open primary demo task
          </Link>
        </div>
      )}

      {/* KPI Row */}
      <section className="grid grid-cols-2 lg:grid-cols-6 gap-4 fw-enter">
        {[
          { label: 'Active Field Tasks', value: totalTasks },
          { label: 'Ready for Review', value: completedReady },
          { label: 'Pending Verification', value: pendingVerification },
          { label: 'Open Challenges', value: openChallenges, accent: openChallenges > 0 },
          { label: 'Contradictions', value: contradictions, danger: contradictions > 0 },
          { label: 'Review Required', value: reviewRequired, danger: reviewRequired > 0 },
        ].map((kpi) => (
          <div key={kpi.label} className="fw-card-lift bg-white border border-[#E2E5E9] rounded-lg p-4">
            <div className="text-xs font-bold text-[#464E59]">{kpi.label}</div>
            <div
              className={`mt-2 text-2xl font-mono font-bold tabular-nums ${
                kpi.danger ? 'text-red-700' : kpi.accent ? 'text-[#D94E07]' : 'text-[#14181D]'
              }`}
            >
              {kpi.value}
            </div>
          </div>
        ))}
      </section>

      {/* Charts Row */}
      <section className="mt-6 grid lg:grid-cols-2 gap-6">
        <div className="min-w-0 bg-white border border-[#E2E5E9] rounded-lg p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-semibold text-[#14181D]">Task Workflow Distribution</h2>
            <span className="text-xs font-mono text-[#636C78] tabular-nums">{totalTasks} total</span>
          </div>
          <div className="h-56 min-w-0">
            <ResponsiveContainer width="100%" height="100%" minWidth={0} debounce={50}>
              <PieChart>
                <Pie
                  data={statusDistribution}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={52}
                  outerRadius={82}
                  paddingAngle={2}
                >
                  {statusDistribution.map((entry) => (
                    <Cell key={entry.name} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-2 flex flex-wrap gap-x-5 gap-y-2 text-xs text-[#464E59]">
            {statusDistribution.map((entry) => (
              <div key={entry.name} className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-sm inline-block" style={{ backgroundColor: entry.color }} />
                <span>{entry.name}</span>
                <span className="font-mono tabular-nums text-[#14181D]">{entry.value}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="min-w-0 bg-white border border-[#E2E5E9] rounded-lg p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-semibold text-[#14181D]">Evidence Quality Distribution</h2>
            <span className="text-xs font-mono text-[#636C78] tabular-nums">{allEvidence.length} uploads</span>
          </div>
          <div className="h-56 min-w-0">
            <ResponsiveContainer width="100%" height="100%" minWidth={0} debounce={50}>
              <BarChart data={evidenceQuality} margin={{ top: 8, right: 16, left: -12, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E5E9" vertical={false} />
                <XAxis dataKey="quality" tick={{ fontSize: 12, fill: '#464E59' }} axisLine={{ stroke: '#E2E5E9' }} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#636C78' }} axisLine={false} tickLine={false} />
                <Tooltip />
                <Bar dataKey="count" fill="#14181D" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <p className="mt-2 text-xs text-[#636C78]">
            Includes active and superseded photographs retained in immutable audit history.
          </p>
        </div>
      </section>

      {/* Recent Tasks Table & Activity Timeline */}
      <section className="mt-6 grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 bg-white border border-[#E2E5E9] rounded-lg overflow-hidden">
          <div className="px-5 py-4 border-b border-[#E2E5E9] flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[#14181D]">Recent Field Tasks</h2>
            <Link to="/tasks" className="text-xs font-medium text-[#D94E07] hover:underline">
              View all tasks
            </Link>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E2E5E9] bg-[#FAFAFB] text-[11px] font-medium text-[#636C78]">
                  <th className="py-2.5 px-4">Task / Unit</th>
                  <th className="py-2.5 px-4">Worker</th>
                  <th className="py-2.5 px-4">Status</th>
                  <th className="py-2.5 px-4">Origin</th>
                  <th className="py-2.5 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF0F2] text-sm">
                {tasks.slice(0, 6).map((t) => (
                  <tr key={t.id} className="hover:bg-[#FAFAFB]">
                    <td className="py-3 px-4">
                      <div className="font-medium text-[#14181D]">{t.equipmentTag}</div>
                      <div className="text-xs font-mono text-[#636C78]">
                        {t.id} · {t.taskCode} v{t.taskPackVersion}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-xs text-[#464E59] whitespace-nowrap">{t.workerName}</td>
                    <td className="py-3 px-4">
                      <StatusIndicator status={t.workflowStatus} compact />
                    </td>
                    <td className="py-3 px-4 text-xs font-mono text-[#636C78]">{t.dataOrigin}</td>
                    <td className="py-3 px-4 text-right">
                      <Link
                        to={`/tasks/${t.id}`}
                        className="inline-flex items-center gap-1 text-xs font-medium text-[#14181D] hover:text-[#EA580C] whitespace-nowrap"
                      >
                        <span>Open</span>
                        <ArrowRight className="w-3 h-3" />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="lg:col-span-4 bg-white border border-[#E2E5E9] rounded-lg p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-semibold text-[#14181D]">Recent Field Activity</h2>
            <span className="text-xs font-mono text-[#636C78] tabular-nums">{dossiers.length} dossiers</span>
          </div>
          <ol className="space-y-4">
            {auditLogs.slice(0, 6).map((log) => (
              <li key={log.id} className="border-b border-[#EEF0F2] pb-3 last:border-b-0 last:pb-0">
                <div className="flex items-center justify-between gap-2 text-[11px] font-mono text-[#636C78]">
                  <span className="text-[#14181D] font-medium truncate">{log.action.replace(/_/g, ' ')}</span>
                  <span className="shrink-0 tabular-nums">{new Date(log.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                </div>
                <p className="mt-1 text-xs text-[#464E59] leading-relaxed">{log.details}</p>
                <div className="mt-1 text-[11px] text-[#8C95A2]">
                  {log.actorName} · {log.dataOrigin}
                </div>
              </li>
            ))}
          </ol>
        </div>
      </section>
    </AppShell>
  );
}
