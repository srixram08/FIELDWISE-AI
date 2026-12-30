import { useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, Lock, ShieldCheck } from 'lucide-react';
import { AppShell } from '../components/AppShell.tsx';
import { SafeImage } from '../components/SafeImage.tsx';
import { StatusIndicator } from '../components/StatusIndicator.tsx';
import { useApp } from '../context/AppContext.tsx';

export function ReviewWorkspacePage() {
  const { tasks, user, isDemoMode, switchDemoRole, addReviewerAction } = useApp();
  const [selectedTaskId, setSelectedTaskId] = useState(
    tasks.find((t) => t.workflowStatus === 'REVIEW_REQUIRED')?.id || tasks[0]?.id || ''
  );
  const [comment, setComment] = useState('');
  const [statusMsg, setStatusMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const selectedTask = tasks.find((t) => t.id === selectedTaskId) || tasks[0];
  const isAuthorized = Boolean(user && ['reviewer', 'supervisor', 'admin'].includes(user.role));

  const performAction = (action: 'COMMENT' | 'REQUEST_EVIDENCE' | 'MAINTAIN_CHALLENGE' | 'RESOLVE_CHALLENGE' | 'MARK_REVIEWED', targetId?: string) => {
    if (!selectedTask) return;
    const text = comment.trim() || (action === 'MARK_REVIEWED' ? 'Reviewed collected evidence and unresolved items.' : 'Reviewer status update.');
    const res = addReviewerAction({
      taskId: selectedTask.id,
      comment: text,
      action,
      targetId,
    });
    if (res.ok) {
      setComment('');
      setStatusMsg({ kind: 'ok', text: `Recorded reviewer action (${action.replace(/_/g, ' ')}) with timestamp.` });
    } else {
      setStatusMsg({ kind: 'err', text: res.error || 'Action denied.' });
    }
  };

  return (
    <AppShell
      title="Expert Reviewer Workspace"
      breadcrumb="FIELDWISE AI / Authorized Technical Review Desk"
    >
      {!isAuthorized && (
        <div className="mb-5 p-4 bg-[#FFF7ED] border border-[#FED7AA] rounded-lg flex flex-wrap items-center justify-between gap-3 text-xs text-[#9A3412]">
          <div className="flex items-center gap-2">
            <Lock className="w-4 h-4 shrink-0" />
            <span>
              Your current role (<strong>{user?.role || 'guest'}</strong>) has read-only access here. Only authorized Reviewer, Supervisor, or Admin roles can resolve challenges or mark dossiers reviewed.
            </span>
          </div>
          {isDemoMode && (
            <button
              type="button"
              onClick={() => switchDemoRole('reviewer')}
              className="px-3 py-1.5 font-medium text-white bg-[#EA580C] rounded hover:bg-[#D94E07]"
            >
              Switch Demo to Reviewer Role
            </button>
          )}
        </div>
      )}

      {statusMsg && (
        <div
          className={`mb-5 px-4 py-2.5 rounded border text-xs ${
            statusMsg.kind === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-red-50 border-red-200 text-red-800'
          }`}
        >
          {statusMsg.text}
        </div>
      )}

      <div className="grid lg:grid-cols-12 gap-6 items-start">
        {/* Queue */}
        <section className="lg:col-span-4 bg-white border border-[#E2E5E9] rounded-lg overflow-hidden">
          <div className="px-4 py-3 border-b border-[#E2E5E9] bg-[#FAFAFB] text-xs font-semibold text-[#14181D]">
            Review Queue ({tasks.length})
          </div>
          <div className="divide-y divide-[#EEF0F2]">
            {tasks.map((t) => {
              const active = t.id === selectedTask?.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setSelectedTaskId(t.id)}
                  className={`w-full text-left p-4 transition-colors ${active ? 'bg-[#FFF7ED]' : 'hover:bg-[#FAFAFB]'}`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-semibold text-[#14181D]">{t.equipmentTag}</span>
                    <StatusIndicator status={t.workflowStatus} compact />
                  </div>
                  <div className="mt-1 text-xs text-[#636C78] font-mono">{t.id} · {t.workerName}</div>
                  {t.reviewedBy && (
                    <div className="mt-1 inline-flex items-center gap-1 text-[11px] text-emerald-700">
                      <CheckCircle2 className="w-3 h-3" />
                      <span>Reviewed by {t.reviewedBy}</span>
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        </section>

        {/* Review Detail */}
        <section className="lg:col-span-8 space-y-5">
          {selectedTask ? (
            <>
              <div className="bg-white border border-[#E2E5E9] rounded-lg p-5">
                <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-[#EEF0F2]">
                  <div>
                    <h2 className="text-base font-semibold text-[#14181D]">{selectedTask.title}</h2>
                    <div className="text-xs font-mono text-[#636C78] mt-1">
                      {selectedTask.id} · {selectedTask.taskCode} v{selectedTask.taskPackVersion} · {selectedTask.dataOrigin}
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <StatusIndicator status={selectedTask.workflowStatus} />
                    {selectedTask.dossierId && (
                      <Link to={`/dossiers/${selectedTask.dossierId}`} className="text-xs font-medium text-[#D94E07] hover:underline">
                        Open Dossier
                      </Link>
                    )}
                  </div>
                </div>

                {/* Transcripts & Evidence Side-by-Side */}
                <div className="mt-4 grid md:grid-cols-2 gap-4">
                  <div className="space-y-3">
                    <h3 className="text-xs font-semibold text-[#14181D]">Worker Transcripts</h3>
                    {selectedTask.voiceRecords.length === 0 ? (
                      <p className="text-xs text-[#636C78]">No voice transcripts recorded.</p>
                    ) : (
                      selectedTask.voiceRecords.map((v) => (
                        <div key={v.id} className="p-3 bg-[#F6F7F8] border border-[#E2E5E9] rounded text-xs space-y-1">
                          <div className="font-mono text-[#636C78]">{v.id} · {v.requirementId} · {v.language}</div>
                          <p className="text-[#14181D]">"{v.rawTranscript}"</p>
                          {v.uncertainSpeechDetected && (
                            <p className="text-[#9A3412] text-[11px]">Flagged uncertain: {v.clarificationPrompt}</p>
                          )}
                        </div>
                      ))
                    )}
                  </div>

                  <div className="space-y-3">
                    <h3 className="text-xs font-semibold text-[#14181D]">Supporting Evidence</h3>
                    {selectedTask.evidence.length === 0 ? (
                      <p className="text-xs text-[#636C78]">No evidence uploaded.</p>
                    ) : (
                      selectedTask.evidence.map((ev) => (
                        <div key={ev.id} className="border border-[#E2E5E9] rounded overflow-hidden text-xs">
                          {ev.type !== 'document' && (
                            <SafeImage src={ev.previewUrl} alt={ev.filename} className="w-full h-28 object-cover border-b border-[#E2E5E9]" />
                          )}
                          <div className="p-2.5">
                            <div className="font-mono text-[#14181D] font-semibold">
                              {ev.id} · {ev.requirementId} · {ev.isActive ? 'ACTIVE' : 'HISTORY'}
                            </div>
                            <p className="text-[#464E59] mt-0.5">{ev.aiDescription}</p>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>

              {/* Open Challenges & Reviewer Decision Controls */}
              <div className="bg-white border border-[#E2E5E9] rounded-lg p-5 space-y-4">
                <h3 className="text-xs font-semibold text-[#14181D] flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-[#EA580C]" />
                  <span>Challenges & Reviewer Actions</span>
                </h3>

                {selectedTask.challenges.length > 0 && (
                  <div className="space-y-2.5">
                    {selectedTask.challenges.map((ch) => (
                      <div key={ch.id} className="p-3 bg-[#FAFAFB] border border-[#E2E5E9] rounded text-xs space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-mono font-semibold text-[#14181D]">
                            {ch.id} · {ch.requirementId} · {ch.category.replace(/_/g, ' ')}
                          </span>
                          <StatusIndicator status={ch.status} compact />
                        </div>
                        <p className="text-[#464E59]">{ch.reason}</p>
                        {ch.status === 'OPEN' && (
                          <div className="flex flex-wrap gap-2">
                            <button
                              type="button"
                              disabled={!isAuthorized}
                              onClick={() => performAction('RESOLVE_CHALLENGE', ch.id)}
                              className="px-3 py-1 bg-[#14181D] text-white rounded text-[11px] disabled:opacity-40"
                            >
                              Resolve Challenge
                            </button>
                            <button
                              type="button"
                              disabled={!isAuthorized}
                              onClick={() => performAction('MAINTAIN_CHALLENGE', ch.id)}
                              className="px-3 py-1 bg-white border border-[#CFD4DC] text-[#2F353D] rounded text-[11px] disabled:opacity-40"
                            >
                              Maintain & Escalate
                            </button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {selectedTask.contradictions.length > 0 && (
                  <div className="space-y-2.5 pt-2 border-t border-[#EEF0F2]">
                    <div className="text-[11px] font-semibold text-red-800">Cross-Modal Contradictions</div>
                    {selectedTask.contradictions.map((ct) => (
                      <div key={ct.id} className="p-3 bg-red-50 border border-red-200 rounded text-xs space-y-1.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-mono font-semibold text-red-900">
                            {ct.id} · {ct.requirementId} · {ct.severity}
                          </span>
                          <StatusIndicator status={ct.status} compact />
                        </div>
                        <p className="text-[#2F353D]">{ct.explanation}</p>
                        {ct.status !== 'RESOLVED_BY_REVIEWER' && (
                          <div className="flex flex-wrap gap-2 pt-1">
                            <button
                              type="button"
                              disabled={!isAuthorized}
                              onClick={() => performAction('RESOLVE_CHALLENGE', ct.id)}
                              className="px-3 py-1 bg-[#14181D] text-white rounded text-[11px] disabled:opacity-40"
                            >
                              Mark Conflict Resolved
                            </button>
                            <button
                              type="button"
                              disabled={!isAuthorized}
                              onClick={() => performAction('MAINTAIN_CHALLENGE', ct.id)}
                              className="px-3 py-1 bg-white border border-red-300 text-red-800 rounded text-[11px] disabled:opacity-40"
                            >
                              Escalate Conflict
                            </button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                <div className="pt-3 border-t border-[#EEF0F2] space-y-3">
                  <textarea
                    rows={3}
                    value={comment}
                    onChange={(e) => setComment(e.target.value)}
                    disabled={!isAuthorized}
                    placeholder={
                      isAuthorized
                        ? 'Enter authorized reviewer observation, evidence request, or sign-off note…'
                        : 'Read-only view (Reviewer role required)'
                    }
                    className="w-full px-3 py-2 text-xs border border-[#CFD4DC] rounded-md disabled:bg-[#F6F7F8]"
                  />
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={!isAuthorized}
                      onClick={() => performAction('COMMENT')}
                      className="px-3.5 py-2 text-xs font-medium bg-white border border-[#CFD4DC] text-[#14181D] rounded-md hover:bg-[#EEF0F2] disabled:opacity-40"
                    >
                      Add Comment
                    </button>
                    <button
                      type="button"
                      disabled={!isAuthorized}
                      onClick={() => performAction('REQUEST_EVIDENCE')}
                      className="px-3.5 py-2 text-xs font-medium bg-[#FFF7ED] border border-[#FED7AA] text-[#9A3412] rounded-md hover:bg-[#FFEDD5] disabled:opacity-40"
                    >
                      Request Additional Evidence
                    </button>
                    <button
                      type="button"
                      disabled={!isAuthorized}
                      onClick={() => performAction('MARK_REVIEWED')}
                      className="px-4 py-2 text-xs font-medium bg-[#EA580C] text-white rounded-md hover:bg-[#D94E07] disabled:opacity-40"
                    >
                      Mark Dossier Reviewed
                    </button>
                  </div>
                </div>

                {selectedTask.reviewerComments.length > 0 && (
                  <div className="pt-3 border-t border-[#EEF0F2] space-y-2">
                    <div className="text-[11px] font-medium text-[#636C78]">Recorded Review History</div>
                    {selectedTask.reviewerComments.map((rc) => (
                      <div key={rc.id} className="p-2.5 bg-[#F6F7F8] rounded text-xs">
                        <div className="font-mono text-[11px] text-[#636C78]">
                          {rc.authorName} ({rc.authorRole}) · {rc.action} · {new Date(rc.timestamp).toLocaleString()}
                        </div>
                        <p className="text-[#14181D] mt-0.5">{rc.comment}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          ) : null}
        </section>
      </div>
    </AppShell>
  );
}
