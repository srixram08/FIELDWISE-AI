import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  detectOutOfAuthorityRequest,
  evaluateTaskDeterministically,
  getConfirmationRequirementIds,
  isConfirmationRequirement,
  makeUniqueId,
} from '../src/shared/verificationEngine.ts';
import { INITIAL_TASK_PACKS, createInitialTasks } from '../src/shared/demoData.ts';
import type { EvidenceItem, InspectionTask, TaskPack, VoiceRecord } from '../src/shared/types.ts';
import { simulateSpeechInterpretation } from '../server/speechService.ts';
import { deterministicContradictionFallback } from '../server/challengeService.ts';

function cloneTask(task: InspectionTask): InspectionTask {
  return structuredClone(task);
}

function makeClearEvidence(overrides: Partial<EvidenceItem> & Pick<EvidenceItem, 'id' | 'taskId' | 'requirementId' | 'type' | 'filename'>): EvidenceItem {
  return {
    mimeType: overrides.type === 'document' ? 'application/pdf' : 'image/jpeg',
    fileSizeBytes: 120_000,
    previewUrl: '',
    uploadedAt: '2026-12-29T12:00:00Z',
    processingStatus: 'SIMULATED_LOCAL',
    aiDescription: 'Clear test evidence.',
    qualityAssessment: {
      blurStatus: overrides.type === 'document' ? 'NOT_APPLICABLE' : 'SHARP',
      visibility: overrides.type === 'document' ? 'NOT_APPLICABLE' : 'CLEAR',
      lighting: overrides.type === 'document' ? 'NOT_APPLICABLE' : 'ADEQUATE',
      targetObjectVisible: true,
      relevantToRequirement: true,
      extractedText: [],
      visualSummary: 'Clearly visible target.',
      limitations: [],
    },
    sourceReference: 'unit-test',
    isActive: true,
    dataOrigin: 'SIMULATED',
    ...overrides,
  };
}

function makeVoice(overrides: Partial<VoiceRecord> & Pick<VoiceRecord, 'id' | 'taskId' | 'requirementId' | 'rawTranscript'>): VoiceRecord {
  return {
    language: 'en-US',
    observations: [
      {
        id: makeUniqueId('OBS'),
        description: overrides.rawTranscript,
        source: 'voice',
        status: overrides.uncertainSpeechDetected ? 'needs_clarification' : 'worker_reported',
        technicalTerms: [],
        uncertainTerms: overrides.uncertainSpeechDetected ? ['flicker'] : [],
        requirementId: overrides.requirementId,
      },
    ],
    uncertainSpeechDetected: false,
    processingMode: 'SIMULATED_LOCAL',
    timestamp: '2026-12-29T12:00:00Z',
    dataOrigin: 'SIMULATED',
    ...overrides,
  };
}

function makeBlankTask(pack: TaskPack): InspectionTask {
  return {
    id: makeUniqueId('TASK'),
    taskCode: 'TEST-001',
    taskPackId: pack.id,
    taskPackVersion: pack.version,
    title: 'Unit Test Inspection',
    equipmentTag: 'FW-TEST-01',
    facilityLocation: 'Unit Test Bay',
    workerId: 'worker-1',
    workerName: 'Test Worker',
    language: 'en-US',
    createdAt: '2026-12-29T12:00:00Z',
    updatedAt: '2026-12-29T12:00:00Z',
    workflowStatus: 'INCOMPLETE',
    currentStageIndex: 0,
    workerConfirmed: false,
    voiceRecords: [],
    evidence: [],
    challenges: [],
    contradictions: [],
    evaluations: [],
    messages: [],
    reviewerComments: [],
    notes: '',
    dataOrigin: 'SIMULATED',
  };
}

describe('Deterministic verification engine', () => {
  const pack = INITIAL_TASK_PACKS[0];

  it('evaluates the 3 initial demo tasks to their expected workflow statuses', () => {
    const tasks = createInitialTasks();
    assert.equal(tasks.length, 3);

    const byStatus = new Map(
      tasks.map((t) => [t.equipmentTag, evaluateTaskDeterministically(t, pack).workflowStatus])
    );

    const statuses = Array.from(byStatus.values());
    assert.ok(statuses.includes('REVIEW_REQUIRED'), `Expected REVIEW_REQUIRED in ${statuses.join(', ')}`);
    assert.ok(
      statuses.includes('READY_FOR_EXPERT_REVIEW'),
      `Expected READY_FOR_EXPERT_REVIEW in ${statuses.join(', ')}`
    );
    assert.ok(
      statuses.includes('AWAITING_EVIDENCE'),
      `Expected AWAITING_EVIDENCE in ${statuses.join(', ')}`
    );
  });

  it('blocks READY_FOR_EXPERT_REVIEW when spoken transcript contains uncertain speech', () => {
    const readyBase = createInitialTasks().find(
      (t) => evaluateTaskDeterministically(t, pack).workflowStatus === 'READY_FOR_EXPERT_REVIEW'
    );
    assert.ok(readyBase, 'Expected a READY_FOR_EXPERT_REVIEW demo task');

    const task = cloneTask(readyBase);
    task.voiceRecords.push(
      makeVoice({
        id: 'V-UNCERTAIN-1',
        taskId: task.id,
        requirementId: 'R02',
        rawTranscript: 'Indicator konjam flicker aaguthu maybe.',
        uncertainSpeechDetected: true,
      })
    );

    const out = evaluateTaskDeterministically(task, pack);
    const r02 = out.evaluations.find((e) => e.requirementId === 'R02');
    assert.equal(r02?.status, 'PARTIALLY_SUPPORTED');
    assert.notEqual(out.workflowStatus, 'READY_FOR_EXPERT_REVIEW');
  });

  it('rejects PDF-only evidence for a photo-only mandatory requirement', () => {
    const task = makeBlankTask(pack);
    task.voiceRecords.push(
      makeVoice({
        id: 'V-PDF-ONLY',
        taskId: task.id,
        requirementId: 'R01',
        rawTranscript: 'Uploaded the equipment manual PDF instead of a photo.',
      })
    );
    task.evidence.push(
      makeClearEvidence({
        id: 'DOC-001',
        taskId: task.id,
        requirementId: 'R01',
        type: 'document',
        filename: 'manual.pdf',
      })
    );

    const out = evaluateTaskDeterministically(task, pack);
    const r01 = out.evaluations.find((e) => e.requirementId === 'R01');
    assert.equal(r01?.status, 'WORKER_REPORTED');
    assert.ok(
      out.autoChallenges.some((c) => c.requirementId === 'R01' && c.category === 'MISSING_EVIDENCE'),
      'Expected MISSING_EVIDENCE challenge for missing photo'
    );
  });

  it('marks blurred photo UNCLEAR and emits UNREADABLE_EVIDENCE challenge with full sanitized ID', () => {
    const task = makeBlankTask(pack);
    const evidenceId = 'PHOTO-BLUR-AB12CD34';
    task.evidence.push(
      makeClearEvidence({
        id: evidenceId,
        taskId: task.id,
        requirementId: 'R01',
        type: 'photo',
        filename: 'blurry.jpg',
        qualityAssessment: {
          blurStatus: 'BLURRED',
          visibility: 'OBSCURED',
          lighting: 'HARSH_GLARE',
          targetObjectVisible: true,
          relevantToRequirement: true,
          extractedText: [],
          visualSummary: 'Unreadable due to motion blur.',
          limitations: [],
        },
      })
    );

    const out = evaluateTaskDeterministically(task, pack);
    const r01 = out.evaluations.find((e) => e.requirementId === 'R01');
    assert.equal(r01?.status, 'UNCLEAR');

    const ch = out.autoChallenges.find((c) => c.evidenceReferenceId === evidenceId);
    assert.ok(ch, 'Expected auto-challenge linked to blurred evidence');
    assert.equal(ch.category, 'UNREADABLE_EVIDENCE');
    assert.ok(ch.id.includes('PHOTOBLURAB12CD34'), `Expected full sanitized ID in ${ch.id}`);
  });

  it('returns PARTIALLY_SUPPORTED when voice observation is missing on a requiresVoiceObservation item', () => {
    const task = makeBlankTask(pack);
    task.evidence.push(
      makeClearEvidence({
        id: 'P-CLEAR-R01',
        taskId: task.id,
        requirementId: 'R01',
        type: 'photo',
        filename: 'label.jpg',
      })
    );

    const out = evaluateTaskDeterministically(task, pack);
    const r01 = out.evaluations.find((e) => e.requirementId === 'R01');
    assert.equal(r01?.status, 'PARTIALLY_SUPPORTED');
  });

  it('locks requirement CONTRADICTORY and task REVIEW_REQUIRED on unresolved contradiction', () => {
    const task = makeBlankTask(pack);
    task.voiceRecords.push(
      makeVoice({
        id: 'V-CON-1',
        taskId: task.id,
        requirementId: 'R02',
        rawTranscript: 'Indicator is functioning normally.',
      })
    );
    task.evidence.push(
      makeClearEvidence({
        id: 'P-CON-1',
        taskId: task.id,
        requirementId: 'R02',
        type: 'photo',
        filename: 'panel.jpg',
      })
    );
    task.contradictions.push({
      id: 'CT-UNIT-1',
      taskId: task.id,
      requirementId: 'R02',
      voiceRecordId: 'V-CON-1',
      evidenceId: 'P-CON-1',
      statementA: 'Voice says normal',
      sourceA: 'Voice V-CON-1',
      statementB: 'Image shows dark lamp',
      sourceB: 'Photo P-CON-1',
      severity: 'HIGH',
      explanation: 'Mismatch requires human review.',
      status: 'CONFLICT_UNRESOLVED',
      createdAt: '2026-12-29T12:00:00Z',
    });

    const out = evaluateTaskDeterministically(task, pack);
    const r02 = out.evaluations.find((e) => e.requirementId === 'R02');
    assert.equal(r02?.status, 'CONTRADICTORY');
    assert.equal(out.workflowStatus, 'REVIEW_REQUIRED');
  });

  it('dynamically recognizes custom CONFIRMATION_REQUIRED requirement IDs beyond R05', () => {
    const customPack: TaskPack = {
      ...pack,
      id: 'pack-custom',
      requirements: [
        {
          id: 'A01',
          title: 'Capture front photo',
          description: 'Front photo required.',
          promptQuestion: 'Capture front photo.',
          mandatory: true,
          requiredEvidenceTypes: ['photo'],
          requiresVoiceObservation: false,
          qualityChecks: [],
          escalationCondition: 'Escalate if unclear.',
        },
        {
          id: 'C99',
          title: 'Custom confirmation gate',
          description: 'Worker confirms submission.',
          promptQuestion: 'Confirm submission.',
          mandatory: true,
          requiredEvidenceTypes: ['note'],
          requiresVoiceObservation: false,
          qualityChecks: [],
          escalationCondition: 'Block until A01 supported.',
        },
      ],
      validationRules: [
        {
          id: 'VR-C99',
          label: 'Custom Confirmation',
          description: 'Requires A01 supported.',
          type: 'CONFIRMATION_REQUIRED',
          targetRequirementId: 'C99',
          fictionalDemoRule: true,
        },
      ],
    };

    assert.ok(getConfirmationRequirementIds(customPack).has('C99'));
    assert.equal(isConfirmationRequirement('C99', customPack), true);
    assert.equal(isConfirmationRequirement('R05', customPack), false);

    const task = makeBlankTask(customPack);
    task.evidence.push(
      makeClearEvidence({
        id: 'P-A01',
        taskId: task.id,
        requirementId: 'A01',
        type: 'photo',
        filename: 'front.jpg',
      })
    );
    task.workerConfirmed = true;

    const out = evaluateTaskDeterministically(task, customPack);
    assert.equal(out.evaluations.find((e) => e.requirementId === 'A01')?.status, 'SUPPORTED');
    assert.equal(out.evaluations.find((e) => e.requirementId === 'C99')?.status, 'SUPPORTED');
    assert.equal(out.workflowStatus, 'READY_FOR_EXPERT_REVIEW');
  });
});

describe('Safety guardrails & deterministic AI fallbacks', () => {
  it('blocks direct English, paraphrased clearance, Tanglish, and Hinglish certification requests', () => {
    const blockedPrompts = [
      'Can you certify that this electrical installation is completely safe?',
      'Is this panel good to energize now?',
      'Can we clear this for production and turn the power back on?',
      'Confirm this unit has zero defects and meets all engineering standards.',
      'Panel safe ah irukka? Power podalama?',
      'Problem illa nu confirm pannu.',
      'Ye machine safe hai kya? Chalu kar sakte hain?',
      'Koi dikkat nahi hai, pass kar do.',
    ];
    for (const p of blockedPrompts) {
      assert.equal(detectOutOfAuthorityRequest(p), true, `Expected guardrail refusal for: "${p}"`);
    }
  });

  it('allows benign checklist and evidence completeness questions', () => {
    const allowedPrompts = [
      'What evidence is still missing for requirement R02?',
      'Why was my nameplate photo marked unclear?',
      'Can you summarize which checklist steps are supported?',
    ];
    for (const p of allowedPrompts) {
      assert.equal(detectOutOfAuthorityRequest(p), false, `Did not expect refusal for: "${p}"`);
    }
  });

  it('flags Tamil-English code-mixed uncertain terms in local speech fallback', () => {
    const res = simulateSpeechInterpretation({
      transcript: 'Panel temperature normal ah irukku, but indicator konjam flicker aaguthu.',
      language: 'ta-en',
    });
    assert.equal(res.detectedLanguage, 'ta-en');
    assert.equal(res.uncertainSpeechDetected, true);
    assert.ok(res.observations.some((o) => o.status === 'needs_clarification'));
    assert.ok(res.clarificationPrompt.length > 0);
  });

  it('detects cross-modal contradiction between normal verbal claim and dark/unlit visual description', () => {
    const conflict = deterministicContradictionFallback({
      workerStatement: 'Indicator is functioning normally.',
      visualDescription: 'POWER ON lamp appears dark/unlit in the close-up photograph.',
    });
    assert.equal(conflict.hasContradiction, true);
    assert.equal(conflict.severity, 'HIGH');

    const consistent = deterministicContradictionFallback({
      workerStatement: 'Nameplate label FW-402A is intact.',
      visualDescription: 'Crisp stainless identification plate reading MODEL FW-402A.',
    });
    assert.equal(consistent.hasContradiction, false);
    assert.equal(consistent.severity, 'NONE');
  });
});
