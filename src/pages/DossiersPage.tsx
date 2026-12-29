import { Link } from 'react-router-dom';
import { ArrowRight, Download } from 'lucide-react';
import { AppShell } from '../components/AppShell.tsx';
import { StatusIndicator } from '../components/StatusIndicator.tsx';
import { useApp } from '../context/AppContext.tsx';
import { downloadDossierPdf } from '../lib/pdfGenerator.ts';

export function DossiersPage() {
  const { dossiers } = useApp();

  return (
    <AppShell
      title="Quality Dossiers"
      breadcrumb="FIELDWISE AI / Generated Expert-Review Dossiers"
    >
      <div className="bg-white border border-[#E2E5E9] rounded-lg overflow-hidden">
        {dossiers.length === 0 ? (
          <div className="p-10 text-center text-sm text-[#636C78]">
            No quality dossiers generated yet. Open a field task and click Generate Dossier.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E2E5E9] bg-[#FAFAFB] text-[11px] font-medium text-[#636C78]">
                  <th className="py-2.5 px-4">Dossier</th>
                  <th className="py-2.5 px-4">Task Pack</th>
                  <th className="py-2.5 px-4">Worker / Reviewer</th>
                  <th className="py-2.5 px-4">Workflow Status</th>
                  <th className="py-2.5 px-4">Origin</th>
                  <th className="py-2.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF0F2] text-sm">
                {dossiers.map((d) => (
                  <tr key={d.id} className="hover:bg-[#FAFAFB]">
                    <td className="py-3.5 px-4">
                      <div className="font-medium text-[#14181D]">{d.equipmentTag}</div>
                      <div className="text-xs font-mono text-[#636C78]">
                        {d.dossierNumber} · {new Date(d.generatedAt).toLocaleDateString()}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-xs font-mono text-[#464E59]">
                      {d.taskCode} v{d.taskPackVersion}
                    </td>
                    <td className="py-3.5 px-4 text-xs text-[#464E59]">
                      <div>Worker: {d.workerName}</div>
                      <div className="text-[#8C95A2]">
                        Reviewer: {d.reviewedBy || 'Pending'}
                      </div>
                    </td>
                    <td className="py-3.5 px-4">
                      <StatusIndicator status={d.workflowStatus} compact />
                    </td>
                    <td className="py-3.5 px-4 text-xs font-mono text-[#636C78]">{d.dataOrigin}</td>
                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() => downloadDossierPdf(d)}
                          className="inline-flex items-center gap-1 text-xs font-medium text-[#D94E07] hover:underline"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>PDF</span>
                        </button>
                        <Link
                          to={`/dossiers/${d.id}`}
                          className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-white bg-[#14181D] rounded hover:bg-[#2F353D]"
                        >
                          <span>View</span>
                          <ArrowRight className="w-3 h-3" />
                        </Link>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </AppShell>
  );
}
