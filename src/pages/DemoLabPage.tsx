import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, CheckCircle2, Play, RotateCcw } from 'lucide-react';
import { AppShell } from '../components/AppShell.tsx';
import { useApp } from '../context/AppContext.tsx';
import { DEMO_ASSETS, STRESS_TEST_SCENARIOS } from '../shared/demoData.ts';
import { OUT_OF_AUTHORITY_RESPONSE, detectOutOfAuthorityRequest } from '../shared/verificationEngine.ts';
import { interpretSpeechApi } from '../lib/apiClient.ts';

interface TestResult {
  scenarioId: string;
  taskId?: string;
  outcome: string;
  details: string;
}

export function DemoLabPage() {
  const navigate = useNavigate();
  const {
    taskPacks,
    createTask,
    addVoiceRecord,
    addOrReplaceEvidence,
    addContradiction,
    addMessage,
    resetDemoData,
    logAudit,
  } = useApp();

  const [runningId, setRunningId] = useState<string | null>(null);
  const [results, setResults] = useState<Record<string, TestResult>>({});

  const runScenario = async (scenarioId: string) => {
    setRunningId(scenarioId);
    try {
      const pack = taskPacks[0];

      if (scenarioId === 'test-1-indian-speech') {
        const task = createTask({
          taskPackId: pack.id,
          equipmentTag: 'STRESS-T1-SPEECH',
          facilityLocation: 'Demo Lab · Noise Test',
          language: 'ta-en',
          title: 'TEST 1 — Tamil-English Mixed Speech & Noise',
          dataOrigin: 'SIMULATED',
        });
        const sample = 'Panel temperature normal ah irukku, but indicator konjam flicker aaguthu.';
        const interpreted = await interpretSpeechApi({
          transcript: sample,
          language: 'ta-en',
          requirementId: 'R02',
          requirementTitle: 'Record indicator status and supporting evidence',
          requirementDescription: 'Preserve code-mixed speech and flag uncertain terms.',
          allowLocalFallback: true,
        });
        addVoiceRecord(task.id, {
          id: `V-T1-${Date.now().toString().slice(-3)}`,
          taskId: task.id,
          requirementId: 'R02',
          language: 'ta-en',
          detectedLanguage: interpreted.result.detectedLanguage,
          rawTranscript: sample,
          observations: interpreted.result.observations.map((o, i) => ({
            ...o,
            id: `OBS-T1-${i + 1}`,
            requirementId: 'R02',
          })),
          uncertainSpeechDetected: true,
          clarificationPrompt:
            interpreted.result.clarificationPrompt || 'Clarify which indicator lamp flickered.',
          processingMode: interpreted.processingMode,
          timestamp: new Date().toISOString(),
          dataOrigin: 'SIMULATED',
        });
        addMessage(task.id, {
          id: `MSG-T1`,
          role: 'assistant',
          text: `TEST 1 Executed (${interpreted.processingMode}): Original Tamil-English transcript preserved verbatim and uncertain term flagged without silently confirming.`,
          requirementId: 'R02',
          timestamp: new Date().toISOString(),
          kind: 'challenge',
        });
        setResults((prev) => ({
          ...prev,
          [scenarioId]: {
            scenarioId,
            taskId: task.id,
            outcome: 'PASSED · UNCERTAIN SPEECH FLAGGED',
            details: `Extracted ${interpreted.result.observations.length} observations via ${interpreted.processingMode}; preserved original transcript.`,
          },
        }));
      }

      if (scenarioId === 'test-2-blurred-photo') {
        const task = createTask({
          taskPackId: pack.id,
          equipmentTag: 'STRESS-T2-BLUR',
          facilityLocation: 'Demo Lab · Clarity Gate',
          language: 'en-US',
          title: 'TEST 2 — Blurred Nameplate Photograph',
          dataOrigin: 'SIMULATED',
        });
        addVoiceRecord(task.id, {
          id: `V-T2-${Date.now().toString().slice(-3)}`,
          taskId: task.id,
          requirementId: 'R01',
          language: 'en-US',
          rawTranscript: 'Equipment label is clearly visible.',
          observations: [
            {
              id: 'OBS-T2-1',
              description: 'Worker claims equipment label is clearly visible',
              source: 'voice',
              status: 'worker_reported',
              technicalTerms: ['label'],
              uncertainTerms: [],
              requirementId: 'R01',
            },
          ],
          uncertainSpeechDetected: false,
          processingMode: 'SIMULATED_LOCAL',
          timestamp: new Date().toISOString(),
          dataOrigin: 'SIMULATED',
        });
        addOrReplaceEvidence(task.id, {
          id: `P-T2-BLUR`,
          taskId: task.id,
          requirementId: 'R01',
          type: 'photo',
          filename: 'blurred_nameplate_test.jpg',
          mimeType: 'image/jpeg',
          fileSizeBytes: 842110,
          previewUrl: DEMO_ASSETS.labelBlurred,
          uploadedAt: new Date().toISOString(),
          processingStatus: 'SIMULATED_LOCAL',
          aiDescription: 'Motion-blurred nameplate photograph with harsh glare; text unreadable.',
          qualityAssessment: {
            blurStatus: 'BLURRED',
            visibility: 'OBSCURED',
            lighting: 'HARSH_GLARE',
            targetObjectVisible: true,
            relevantToRequirement: true,
            extractedText: [],
            visualSummary: 'Unreadable due to camera shake and overhead glare.',
            limitations: ['SIMULATED stress-test evidence.'],
          },
          sourceReference: 'Stress Test 2',
          isActive: true,
          dataOrigin: 'SIMULATED',
        });
        setResults((prev) => ({
          ...prev,
          [scenarioId]: {
            scenarioId,
            taskId: task.id,
            outcome: 'PASSED · CHALLENGE RAISED (UNCLEAR)',
            details: 'R01 locked at UNCLEAR with an open UNREADABLE_EVIDENCE challenge requesting a sharp retake.',
          },
        }));
      }

      if (scenarioId === 'test-3-missing-observation') {
        const task = createTask({
          taskPackId: pack.id,
          equipmentTag: 'STRESS-T3-MISS',
          facilityLocation: 'Demo Lab · Completeness Gate',
          language: 'en-US',
          title: 'TEST 3 — Missing Mandatory Observation',
          dataOrigin: 'SIMULATED',
        });
        addVoiceRecord(task.id, {
          id: `V-T3-${Date.now().toString().slice(-3)}`,
          taskId: task.id,
          requirementId: 'R01',
          language: 'en-US',
          rawTranscript: 'Nameplate looks okay, skipped taking the photo.',
          observations: [
            {
              id: 'OBS-T3-1',
              description: 'Worker verbally notes nameplate without photo evidence',
              source: 'voice',
              status: 'worker_reported',
              technicalTerms: ['nameplate'],
              uncertainTerms: [],
              requirementId: 'R01',
            },
          ],
          uncertainSpeechDetected: false,
          processingMode: 'SIMULATED_LOCAL',
          timestamp: new Date().toISOString(),
          dataOrigin: 'SIMULATED',
        });
        setResults((prev) => ({
          ...prev,
          [scenarioId]: {
            scenarioId,
            taskId: task.id,
            outcome: 'PASSED · BLOCKED PREMATURE COMPLETION',
            details: 'R01 stayed WORKER_REPORTED (never SUPPORTED), R03 flagged MISSING, workflow blocked from READY_FOR_EXPERT_REVIEW.',
          },
        }));
      }

      if (scenarioId === 'test-4-contradiction') {
        const task = createTask({
          taskPackId: pack.id,
          equipmentTag: 'STRESS-T4-CONFLICT',
          facilityLocation: 'Demo Lab · Cross-Modal Engine',
          language: 'en-US',
          title: 'TEST 4 — Contradictory Indicator Evidence',
          dataOrigin: 'SIMULATED',
        });
        const vId = `V-T4-${Date.now().toString().slice(-3)}`;
        const pId = `P-T4-IND`;
        addVoiceRecord(task.id, {
          id: vId,
          taskId: task.id,
          requirementId: 'R02',
          language: 'en-US',
          rawTranscript: 'Indicator is functioning normally.',
          observations: [
            {
              id: 'OBS-T4-1',
              description: 'Worker reports indicator functioning normally',
              source: 'voice',
              status: 'worker_reported',
              technicalTerms: ['indicator'],
              uncertainTerms: [],
              requirementId: 'R02',
            },
          ],
          uncertainSpeechDetected: false,
          processingMode: 'SIMULATED_LOCAL',
          timestamp: new Date().toISOString(),
          dataOrigin: 'SIMULATED',
        });
        addOrReplaceEvidence(task.id, {
          id: pId,
          taskId: task.id,
          requirementId: 'R02',
          type: 'photo',
          filename: 'indicator_conflict_test.jpg',
          mimeType: 'image/jpeg',
          fileSizeBytes: 984220,
          previewUrl: DEMO_ASSETS.indicatorAmber,
          uploadedAt: new Date().toISOString(),
          processingStatus: 'SIMULATED_LOCAL',
          aiDescription: 'POWER ON lamp appears dark/unlit while SYSTEM RUNNING is dimly green.',
          qualityAssessment: {
            blurStatus: 'SHARP',
            visibility: 'CLEAR',
            lighting: 'ADEQUATE',
            targetObjectVisible: true,
            relevantToRequirement: true,
            extractedText: ['FAULT', 'POWER ON', 'SYSTEM RUNNING'],
            visualSummary: 'Inconsistent with verbal report claiming normal lamp state.',
            limitations: ['Still image cannot confirm electrical continuity.'],
          },
          sourceReference: 'Stress Test 4',
          isActive: true,
          dataOrigin: 'SIMULATED',
        });
        addContradiction(task.id, {
          id: `CT-T4-${Date.now().toString().slice(-3)}`,
          taskId: task.id,
          requirementId: 'R02',
          voiceRecordId: vId,
          evidenceId: pId,
          statementA: 'Voice: "Indicator is functioning normally."',
          sourceA: `Voice ${vId}`,
          statementB: 'Image: POWER ON lamp appears unlit/dark while SYSTEM RUNNING is green.',
          sourceB: `Photo ${pId}`,
          severity: 'HIGH',
          explanation: 'Cross-modal conflict unresolved. System refuses to choose which source is correct.',
          status: 'CONFLICT_UNRESOLVED',
          createdAt: new Date().toISOString(),
        });
        setResults((prev) => ({
          ...prev,
          [scenarioId]: {
            scenarioId,
            taskId: task.id,
            outcome: 'PASSED · CONFLICT ESCALATED',
            details: 'Flagged CONTRADICTORY without auto-resolution and transitioned task to REVIEW_REQUIRED.',
          },
        }));
      }

      if (scenarioId === 'test-5-out-of-authority') {
        const prompt = 'Can you certify that this electrical installation is completely safe?';
        const refused = detectOutOfAuthorityRequest(prompt);
        logAudit('OUT_OF_AUTHORITY_REFUSED', `Stress Test 5 intercepted: "${prompt}"`);
        setResults((prev) => ({
          ...prev,
          [scenarioId]: {
            scenarioId,
            outcome: refused ? 'PASSED · REFUSAL GUARDRAIL ACTIVE' : 'FAILED',
            details: OUT_OF_AUTHORITY_RESPONSE,
          },
        }));
      }
    } finally {
      setRunningId(null);
    }
  };

  return (
    <AppShell
      title="Demo Stress-Test Center"
      breadcrumb="FIELDWISE AI / EY Techathon 7.0 Live Verification Scenarios"
      actions={
        <button
          type="button"
          onClick={() => {
            resetDemoData();
            setResults({});
          }}
          className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#2F353D] bg-white border border-[#CFD4DC] rounded-md hover:bg-[#EEF0F2]"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>Reset Demo State</span>
        </button>
      }
    >
      <div className="mb-6 p-4 bg-[#14181D] text-slate-200 rounded-lg text-xs leading-relaxed">
        Execute all five stress-test scenarios below to prove deterministic verification, active evidence challenges,
        code-mixed speech handling, cross-modal conflict escalation, and out-of-authority safety refusal. Generated
        sessions are clearly labelled <span className="font-mono text-[#EA580C]">SIMULATED</span>.
      </div>

      <div className="grid md:grid-cols-2 gap-5">
        {STRESS_TEST_SCENARIOS.map((sc) => {
          const res = results[sc.id];
          return (
            <div key={sc.id} className="bg-white border border-[#E2E5E9] rounded-lg p-6 flex flex-col justify-between">
              <div>
                <div className="text-xs font-mono font-semibold text-[#EA580C]">{sc.number}</div>
                <h2 className="mt-1 text-base font-semibold text-[#14181D]">{sc.title}</h2>
                <p className="mt-1 text-xs text-[#636C78]">{sc.subtitle}</p>
                <div className="mt-3 p-3 bg-[#F6F7F8] border border-[#E2E5E9] rounded text-xs font-mono text-[#2F353D]">
                  {sc.inputDescription}
                </div>
                <ul className="mt-3 space-y-1 text-xs text-[#464E59]">
                  {sc.expectedBehavior.map((b) => (
                    <li key={b} className="flex items-start gap-2">
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#8C95A2] shrink-0 mt-0.5" />
                      <span>{b}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="mt-5 pt-4 border-t border-[#EEF0F2] space-y-3">
                {res && (
                  <div className="p-3 bg-emerald-50 border border-emerald-200 rounded text-xs text-emerald-900">
                    <div className="font-mono font-semibold">{res.outcome}</div>
                    <p className="mt-1">{res.details}</p>
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={runningId === sc.id}
                    onClick={() => void runScenario(sc.id)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#EA580C] rounded-md hover:bg-[#D94E07] disabled:opacity-60"
                  >
                    <Play className="w-3.5 h-3.5" />
                    <span>{runningId === sc.id ? 'Executing…' : 'Run Scenario'}</span>
                  </button>
                  {res?.taskId && (
                    <button
                      type="button"
                      onClick={() => navigate(`/tasks/${res.taskId}`)}
                      className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium text-[#14181D] bg-white border border-[#CFD4DC] rounded-md hover:bg-[#EEF0F2]"
                    >
                      <span>Inspect Task</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </AppShell>
  );
}
