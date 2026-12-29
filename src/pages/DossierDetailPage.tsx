import { Link, useParams } from 'react-router-dom';
import { AlertTriangle, Download, GitBranch, ShieldAlert } from 'lucide-react';
import { AppShell } from '../components/AppShell.tsx';
import { SafeImage } from '../components/SafeImage.tsx';
import { StatusIndicator } from '../components/StatusIndicator.tsx';
import { useApp } from '../context/AppContext.tsx';
import { downloadDossierPdf } from '../lib/pdfGenerator.ts';

export function DossierDetailPage() {
  const { id } = useParams();
  const { dossiers } = useApp();
  const dossier = dossiers.find((d) => d.id === id);

  if (!dossier) {
    return (
      <AppShell title="Dossier Not Found" breadcrumb="FIELDWISE AI / Quality Dossiers">
        <div className="bg-white border border-[#E2E5E9] rounded-lg p-8 text-center">
          <p className="text-sm text-[#464E59]">The requested dossier could not be found.</p>
          <Link to="/dossiers" className="mt-4 inline-flex px-4 py-2 text-xs font-medium text-white bg-[#14181D] rounded-md">
            Back to Dossiers
          </Link>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell
      title={`Quality Dossier — ${dossier.dossierNumber}`}
      breadcrumb={`${dossier.taskCode} v${dossier.taskPackVersion} / ${dossier.equipmentTag} · ${dossier.dataOrigin}`}
      actions={
        <>
          <Link
            to={`/evidence-graph/${dossier.taskId}`}
            className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#2F353D] bg-white border border-[#CFD4DC] rounded-md hover:bg-[#EEF0F2]"
          >
            <GitBranch className="w-3.5 h-3.5" />
            <span>Graph</span>
          </Link>
          <button
            type="button"
            onClick={() => downloadDossierPdf(dossier)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[#EA580C] rounded-md hover:bg-[#D94E07]"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Download PDF</span>
          </button>
        </>
      }
    >
      {/* Prominent Non-Certification Disclaimer */}
      <div className="mb-6 bg-[#FFF7ED] border border-[#EA580C] rounded-lg p-4 flex items-start gap-3">
        <ShieldAlert className="w-5 h-5 text-[#EA580C] shrink-0 mt-0.5" />
        <div className="text-xs leading-relaxed text-[#9A3412]">
          <strong className="block text-[#7C2D12] mb-0.5">Non-Certifying Evidence Assessment Disclaimer</strong>
          {dossier.disclaimer}
        </div>
      </div>

      {/* Metadata Card */}
      <section className="bg-white border border-[#E2E5E9] rounded-lg p-6 mb-6">
        <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-[#EEF0F2]">
          <div>
            <h2 className="text-lg font-bold text-[#14181D]">{dossier.title}</h2>
            <p className="text-xs font-mono text-[#636C78] mt-1">
              {dossier.dossierNumber} · Task Pack {dossier.taskCode} v{dossier.taskPackVersion} · {dossier.facilityLocation}
            </p>
          </div>
          <StatusIndicator status={dossier.workflowStatus} />
        </div>

        <div className="mt-4 grid sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
          <div><div className="text-[#636C78]">Equipment ID</div><div className="font-mono font-semibold text-[#14181D] mt-0.5">{dossier.equipmentTag}</div></div>
          <div><div className="text-[#636C78]">Frontline Worker</div><div className="font-medium text-[#14181D] mt-0.5">{dossier.workerName}</div></div>
          <div><div className="text-[#636C78]">Generated Timestamp</div><div className="font-mono text-[#14181D] mt-0.5">{new Date(dossier.generatedAt).toLocaleString()}</div></div>
          <div><div className="text-[#636C78]">Reviewer Sign-Off</div><div className="font-medium text-[#14181D] mt-0.5">{dossier.reviewedBy || 'Pending Expert Review'}</div></div>
        </div>

        <div className="mt-5 pt-4 border-t border-[#EEF0F2]">
          <div className="text-xs font-semibold text-[#14181D] mb-1">
            Executive Narrative <span className="font-mono font-normal text-[#636C78]">({dossier.narrativeMode})</span>
          </div>
          <p className="text-sm text-[#464E59] leading-relaxed">{dossier.narrativeSummary}</p>
        </div>
      </section>

      {/* Checklist Evaluations & Uncertainty Ledger */}
      <section className="bg-white border border-[#E2E5E9] rounded-lg overflow-hidden mb-6">
        <div className="px-6 py-4 border-b border-[#E2E5E9] bg-[#FAFAFB] text-sm font-semibold text-[#14181D]">
          Checklist Verification & Uncertainty Ledger
        </div>
        <div className="divide-y divide-[#EEF0F2]">
          {dossier.evaluations.map((ev) => (
            <div key={ev.requirementId} className="p-5 space-y-2 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="font-semibold text-sm text-[#14181D]">
                  <span className="font-mono text-[#EA580C] mr-2">{ev.requirementId}</span>
                  {ev.title}
                </div>
                <div className="flex items-center gap-3">
                  <span className="font-mono text-[#636C78]">Uncertainty: {ev.uncertaintyLevel}</span>
                  <StatusIndicator status={ev.status} compact />
                </div>
              </div>
              <div className="grid md:grid-cols-2 gap-3 pt-1">
                <div><span className="font-medium text-[#636C78]">Worker Reported:</span> <span className="text-[#2F353D]">{ev.workerReportedSummary}</span></div>
                <div><span className="font-medium text-[#636C78]">System Extracted:</span> <span className="text-[#2F353D]">{ev.systemExtractedSummary}</span></div>
                <div><span className="font-medium text-[#636C78]">Evidence Supports:</span> <span className="text-[#2F353D]">{ev.evidenceSupportedSummary}</span></div>
                <div><span className="font-medium text-[#636C78]">Unknowns:</span> <span className="text-[#9A3412]">{ev.unknowns.join('; ') || 'None noted'}</span></div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Evidence Register */}
      <section className="bg-white border border-[#E2E5E9] rounded-lg p-6 mb-6">
        <h3 className="text-sm font-semibold text-[#14181D] mb-4">
          Linked Evidence Register ({dossier.evidence.length} records, including immutable history)
        </h3>
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {dossier.evidence.map((ev) => (
            <div key={ev.id} className="border border-[#E2E5E9] rounded-md overflow-hidden">
              {ev.type !== 'document' && (
                <SafeImage src={ev.previewUrl} alt={ev.filename} className="w-full h-36 object-cover border-b border-[#E2E5E9]" />
              )}
              <div className="p-3 text-xs space-y-1">
                <div className="flex items-center justify-between font-mono">
                  <span className="font-semibold text-[#14181D]">{ev.id} · {ev.requirementId}</span>
                  <span className={ev.isActive ? 'text-emerald-700' : 'text-[#636C78]'}>{ev.isActive ? 'ACTIVE' : 'HISTORY'}</span>
                </div>
                <div className="text-[#464E59]">{ev.filename}</div>
                <div className="text-[11px] font-mono text-[#636C78]">
                  {ev.qualityAssessment.blurStatus} · {ev.qualityAssessment.lighting}
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Challenges & Contradictions */}
      {(dossier.challenges.length > 0 || dossier.contradictions.length > 0) && (
        <section className="bg-white border border-[#E2E5E9] rounded-lg p-6 mb-6 space-y-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-[#14181D]">
            <AlertTriangle className="w-4 h-4 text-[#EA580C]" />
            <span>Challenges & Unresolved Contradictions</span>
          </div>
          {dossier.challenges.map((ch) => (
            <div key={ch.id} className="p-3.5 bg-[#FFF7ED] border border-[#FED7AA] rounded text-xs">
              <div className="font-mono font-semibold text-[#9A3412]">{ch.id} · {ch.category} · {ch.status}</div>
              <p className="mt-1 text-[#464E59]">{ch.reason}</p>
            </div>
          ))}
          {dossier.contradictions.map((ct) => (
            <div key={ct.id} className="p-3.5 bg-red-50 border border-red-200 rounded text-xs">
              <div className="font-mono font-semibold text-red-800">{ct.id} · {ct.status}</div>
              <p className="mt-1 text-red-900">{ct.statementA} vs. {ct.statementB}</p>
            </div>
          ))}
        </section>
      )}
    </AppShell>
  );
}
