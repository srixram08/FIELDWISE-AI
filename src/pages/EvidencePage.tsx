import { useState } from 'react';
import { Link } from 'react-router-dom';
import { FileText, History, X } from 'lucide-react';
import { AppShell } from '../components/AppShell.tsx';
import { SafeImage } from '../components/SafeImage.tsx';
import { useApp } from '../context/AppContext.tsx';
import type { EvidenceItem } from '../shared/types.ts';

export function EvidencePage() {
  const { tasks } = useApp();
  const [filterMode, setFilterMode] = useState<'ALL' | 'ACTIVE' | 'SUPERSEDED' | 'BLURRED'>('ALL');
  const [selected, setSelected] = useState<(EvidenceItem & { equipmentTag: string }) | null>(null);

  const allEvidence = tasks.flatMap((t) =>
    t.evidence.map((ev) => ({ ...ev, equipmentTag: t.equipmentTag }))
  );

  const filtered = allEvidence.filter((ev) => {
    if (filterMode === 'ACTIVE') return ev.isActive;
    if (filterMode === 'SUPERSEDED') return !ev.isActive;
    if (filterMode === 'BLURRED') return ev.qualityAssessment.blurStatus === 'BLURRED';
    return true;
  });

  return (
    <AppShell
      title="Evidence Library"
      breadcrumb="FIELDWISE AI / Photos, Documents & Immutable History"
    >
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="text-xs font-mono text-[#636C78] tabular-nums">
          {filtered.length} of {allEvidence.length} evidence records shown
        </div>
        <div className="flex items-center gap-1 p-1 bg-[#EEF0F2] rounded-md">
          {(
            [
              ['ALL', 'All Evidence'],
              ['ACTIVE', 'Active'],
              ['SUPERSEDED', 'History (Superseded)'],
              ['BLURRED', 'Flagged Blurred'],
            ] as const
          ).map(([val, label]) => (
            <button
              key={val}
              type="button"
              onClick={() => setFilterMode(val)}
              className={`px-3 py-1.5 text-xs font-medium rounded whitespace-nowrap ${
                filterMode === val ? 'bg-white text-[#14181D] shadow-xs' : 'text-[#636C78] hover:text-[#14181D]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="bg-white border border-[#E2E5E9] rounded-lg p-10 text-center text-sm text-[#636C78]">
          No evidence items match this filter.
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {filtered.map((ev) => (
            <button
              key={`${ev.taskId}-${ev.id}`}
              type="button"
              onClick={() => setSelected(ev)}
              className="text-left bg-white border border-[#E2E5E9] rounded-lg overflow-hidden hover:border-[#CFD4DC] transition-colors flex flex-col"
            >
              {ev.type === 'document' ? (
                <div className="h-44 bg-[#FAFAFB] border-b border-[#E2E5E9] flex flex-col items-center justify-center gap-2 text-[#464E59]">
                  <FileText className="w-8 h-8" />
                  <span className="text-xs font-mono">PDF Document</span>
                </div>
              ) : (
                <SafeImage
                  src={ev.previewUrl}
                  alt={ev.filename}
                  className={`w-full h-44 object-cover border-b border-[#E2E5E9] ${!ev.isActive ? 'opacity-65 grayscale-[30%]' : ''}`}
                />
              )}
              <div className="p-4 flex-1 flex flex-col justify-between gap-2">
                <div>
                  <div className="flex items-center justify-between gap-2 text-[11px] font-mono">
                    <span className="font-semibold text-[#14181D]">
                      {ev.id} · {ev.requirementId}
                    </span>
                    <span className={ev.isActive ? 'text-emerald-700' : 'text-[#636C78]'}>
                      {ev.isActive ? 'ACTIVE' : 'SUPERSEDED'}
                    </span>
                  </div>
                  <div className="mt-1 text-sm font-medium text-[#14181D] truncate">{ev.filename}</div>
                  <p className="mt-1 text-xs text-[#464E59] line-clamp-2">{ev.aiDescription}</p>
                </div>
                <div className="pt-2 border-t border-[#EEF0F2] text-[11px] font-mono text-[#636C78] flex items-center justify-between gap-2">
                  <span>{ev.equipmentTag}</span>
                  <span>{ev.qualityAssessment.blurStatus} · {ev.dataOrigin}</span>
                </div>
              </div>
            </button>
          ))}
        </div>
      )}

      {/* Detail Modal */}
      {selected && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white border border-[#E2E5E9] rounded-lg max-w-2xl w-full max-h-[90vh] overflow-y-auto">
            <div className="px-5 py-4 border-b border-[#E2E5E9] flex items-center justify-between">
              <div>
                <div className="text-xs font-mono text-[#636C78]">
                  {selected.id} · {selected.taskId} · {selected.requirementId}
                </div>
                <h2 className="text-base font-semibold text-[#14181D]">{selected.filename}</h2>
              </div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="p-1.5 text-[#636C78] hover:text-[#14181D]"
                aria-label="Close modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {selected.type !== 'document' && (
              <SafeImage src={selected.previewUrl} alt={selected.filename} className="w-full max-h-80 object-cover border-b border-[#E2E5E9]" />
            )}
            <div className="p-5 space-y-3 text-xs">
              {!selected.isActive && (
                <div className="flex items-center gap-2 p-2.5 bg-[#FAFAFB] border border-[#E2E5E9] rounded text-[#464E59]">
                  <History className="w-4 h-4 shrink-0" />
                  <span>Preserved historical record. Superseded by {selected.supersededById}.</span>
                </div>
              )}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono bg-[#F6F7F8] p-3 rounded border border-[#E2E5E9]">
                <div><div className="text-[#636C78]">Blur</div><div className="text-[#14181D] font-semibold">{selected.qualityAssessment.blurStatus}</div></div>
                <div><div className="text-[#636C78]">Visibility</div><div className="text-[#14181D] font-semibold">{selected.qualityAssessment.visibility}</div></div>
                <div><div className="text-[#636C78]">Lighting</div><div className="text-[#14181D] font-semibold">{selected.qualityAssessment.lighting}</div></div>
                <div><div className="text-[#636C78]">Processing</div><div className="text-[#14181D] font-semibold">{selected.processingStatus}</div></div>
              </div>
              <div>
                <div className="font-semibold text-[#14181D] mb-1">Description</div>
                <p className="text-[#464E59] leading-relaxed">{selected.aiDescription}</p>
              </div>
              {selected.qualityAssessment.extractedText.length > 0 && (
                <div>
                  <div className="font-semibold text-[#14181D] mb-1">Extracted Readable Text</div>
                  <p className="font-mono text-[#2F353D]">{selected.qualityAssessment.extractedText.join(' · ')}</p>
                </div>
              )}
              <div>
                <div className="font-semibold text-[#14181D] mb-1">Limitations</div>
                <p className="text-[#636C78]">{selected.qualityAssessment.limitations.join(' ')}</p>
              </div>
              <div className="pt-3 border-t border-[#EEF0F2] flex justify-between items-center">
                <span className="font-mono text-[#636C78]">{selected.sourceReference}</span>
                <Link
                  to={`/tasks/${selected.taskId}`}
                  onClick={() => setSelected(null)}
                  className="px-3 py-1.5 font-medium text-white bg-[#14181D] rounded hover:bg-[#2F353D]"
                >
                  Open Task
                </Link>
              </div>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
