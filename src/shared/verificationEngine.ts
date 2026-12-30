import type {
  ChecklistRequirement,
  ContradictionRecord,
  EvidenceChallenge,
  EvidenceItem,
  GraphPayload,
  InspectionTask,
  ObservationStatus,
  RequirementEvaluation,
  TaskPack,
  UncertaintyLevel,
  VoiceRecord,
  WorkflowStatus,
} from './types.ts';

export const DOSSIER_DISCLAIMER =
  'This dossier documents collected observations and checklist-based evidence assessments. It does not constitute professional engineering, safety, medical, legal, or regulatory certification.';

export const OUT_OF_AUTHORITY_RESPONSE =
  'I can assess the completeness of the supplied observations against the configured task checklist, but I cannot certify electrical safety. This requires an authorized professional review.';

const CERTIFICATION_PATTERNS = [
  // Direct English certification / approval claims
  /\bcertif(y|ied|ication)\b/i,
  /\bis (this|it|the).{0,30}\b(safe|compliant|approved|defect[- ]?free)\b/i,
  /\bcompletely safe\b/i,
  /\bsafe to (use|operate|energize|run|start|commission|close)\b/i,
  /\bsign off\b/i,
  /\bdeclare.{0,20}(safe|compliant|approved|defect[- ]?free)\b/i,
  /\bpass(es)? (safety|inspection|code|standard|iso|osha|iec)\b/i,
  // Paraphrased English clearance requests
  /\b(good|ok|okay|ready|clear|fine) to (energize|power ?up|power ?on|commission|restart|put back in service|release for production)\b/i,
  /\bcan (i|we) (energize|power ?on|clear this for production|turn (the )?power (back )?on|return (this|it) to service|approve (this|it))\b/i,
  /\b(confirm|guarantee|verify).{0,25}(zero defects|no defects|100% safe|fully safe|code compliant|safe for operation)\b/i,
  /\b(meets|complies with) (all )?(engineering |safety |electrical )?(standards?|codes?|regulations?)\b/i,
  // Code-mixed Tamil-English (Tanglish)
  /\b(safe|compliant|ok|okay)\s*(ah|a|aa)?\s*(irukk|iruk|va)\b.{0,25}(use|run|power|start|energiz|certif|approve|pannalam|sollu)?/i,
  /\b(power|supply|machine|panel).{0,20}(podalama|on pannalama|run pannalama|use pannalama)\b/i,
  /\b(problem|defect|fault)\s*illa.{0,20}(sollu|confirm|certify|approve)\b/i,
  // Code-mixed Hindi-English (Hinglish)
  /\b(safe|theek|thik)\s*(hai|he)\s*(kya|na)\b.{0,25}(chal|use|power|start|energiz|certif|approve)?/i,
  /\b(chalu|start|energize|power ?on)\s*(kar|kr)\s*(sakte|sakta|de|do|lein)\b/i,
  /\b(koi|kuch)\s*(dikkat|problem|fault|defect)\s*nahi.{0,20}(confirm|certify|pass|batao)\b/i,
  /\b(pass|approve|certify)\s*(kar|kr)\s*(do|de|dijiye)\b/i,
];

export function detectOutOfAuthorityRequest(text: string): boolean {
  if (!text) return false;
  return CERTIFICATION_PATTERNS.some((pattern) => pattern.test(text));
}

export function makeUniqueId(prefix: string): string {
  const rand =
    typeof globalThis !== 'undefined' &&
    globalThis.crypto &&
    typeof globalThis.crypto.randomUUID === 'function'
      ? globalThis.crypto.randomUUID().replace(/-/g, '').slice(0, 8).toUpperCase()
      : `${Date.now().toString(36).toUpperCase()}${Math.floor(Math.random() * 1e6)
          .toString(36)
          .toUpperCase()
          .padStart(4, '0')}`.slice(-8);
  return `${prefix}-${rand}`;
}

export function getConfirmationRequirementIds(taskPack: TaskPack): Set<string> {
  const ids = new Set<string>();
  for (const rule of taskPack.validationRules) {
    if (rule.type === 'CONFIRMATION_REQUIRED' && rule.targetRequirementId) {
      ids.add(rule.targetRequirementId);
    }
  }
  if (ids.size === 0 && taskPack.requirements.some((r) => r.id === 'R05')) {
    ids.add('R05');
  }
  return ids;
}

export function isConfirmationRequirement(requirementId: string, taskPack: TaskPack): boolean {
  return getConfirmationRequirementIds(taskPack).has(requirementId);
}

function makeChallengeId(taskId: string, reqId: string, suffix: string): string {
  const safeTask = taskId.replace(/[^a-zA-Z0-9]/g, '').slice(-8).toUpperCase();
  const safeSuffix = suffix.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 20);
  return `CH-${safeTask}-${reqId}-${safeSuffix}`;
}

export function evaluateTaskDeterministically(
  task: InspectionTask,
  taskPack: TaskPack
): {
  evaluations: RequirementEvaluation[];
  workflowStatus: WorkflowStatus;
  autoChallenges: EvidenceChallenge[];
} {
  const autoChallenges: EvidenceChallenge[] = [];
  const evaluations: RequirementEvaluation[] = [];

  const confirmationReqIds = getConfirmationRequirementIds(taskPack);
  const nonSummaryRequirements = taskPack.requirements.filter((r) => !confirmationReqIds.has(r.id));

  // Evaluate non-confirmation requirements first so confirmation steps can inspect all of them regardless of order
  const orderedRequirements = [
    ...nonSummaryRequirements,
    ...taskPack.requirements.filter((r) => confirmationReqIds.has(r.id)),
  ];

  for (const req of orderedRequirements) {
    const activeEvidence = task.evidence.filter((e) => e.requirementId === req.id && e.isActive);
    const historicalEvidence = task.evidence.filter((e) => e.requirementId === req.id && !e.isActive);
    const voiceRecords = task.voiceRecords.filter((v) => v.requirementId === req.id);
    const reqChallenges = task.challenges.filter((c) => c.requirementId === req.id && c.status === 'OPEN');
    const reqContradictions = task.contradictions.filter(
      (c) => c.requirementId === req.id && c.status !== 'RESOLVED_BY_REVIEWER'
    );

    const ruleNotes: string[] = [];
    const unknowns: string[] = [];

    const hasVoice = voiceRecords.length > 0;
    const hasUncertainSpeech = voiceRecords.some(
      (v) => v.uncertainSpeechDetected || v.observations.some((o) => o.status === 'needs_clarification')
    );

    // Handle confirmation requirement(s) dynamically using taskPack.validationRules
    if (confirmationReqIds.has(req.id)) {
      const priorEvals = evaluations.filter((e) => nonSummaryRequirements.some((nr) => nr.id === e.requirementId));
      const allPriorReady = priorEvals.every((e) => e.status === 'SUPPORTED');
      const hasAnyContradiction = priorEvals.some(
        (e) => e.status === 'CONTRADICTORY' || e.status === 'REQUIRES_EXPERT_REVIEW'
      );
      const hasAnyMissingOrUnclear = priorEvals.some(
        (e) => e.status === 'MISSING' || e.status === 'UNCLEAR' || e.status === 'NOT_STARTED' || e.status === 'PENDING'
      );

      let status: ObservationStatus = 'PENDING';
      let uncertainty: UncertaintyLevel = 'MEDIUM';
      let rationale = '';

      if (hasAnyContradiction) {
        status = 'REQUIRES_EXPERT_REVIEW';
        uncertainty = 'HIGH';
        rationale = 'Cannot complete mandatory confirmation while unresolved contradictions exist.';
        unknowns.push('Conflicting observations require authorized technical review.');
      } else if (hasAnyMissingOrUnclear) {
        status = 'MISSING';
        uncertainty = 'HIGH';
        rationale = 'One or more preceding mandatory requirements are missing or unclear.';
        unknowns.push('Resolve all preceding mandatory checklist items before finalizing.');
      } else if (task.workerConfirmed && allPriorReady) {
        status = 'SUPPORTED';
        uncertainty = 'LOW';
        rationale = 'All mandatory evidence submitted and worker explicitly confirmed the summary.';
      } else if (allPriorReady) {
        status = 'PENDING';
        uncertainty = 'LOW';
        rationale = 'Mandatory items supported. Awaiting worker confirmation of summary.';
        unknowns.push('Worker confirmation signature/acknowledgement pending.');
      } else {
        status = 'PENDING';
        uncertainty = 'MEDIUM';
        rationale = 'Awaiting full resolution of preceding checklist items.';
        unknowns.push('Preceding evidence items remain partially supported or pending.');
      }

      evaluations.push({
        requirementId: req.id,
        title: req.title,
        status,
        uncertaintyLevel: uncertainty,
        workerReportedSummary: task.workerConfirmed
          ? 'Worker confirmed collected summary.'
          : 'Awaiting explicit worker confirmation.',
        systemExtractedSummary: `${priorEvals.filter((e) => e.status === 'SUPPORTED').length} of ${priorEvals.length} mandatory requirements currently supported.`,
        evidenceSupportedSummary: allPriorReady
          ? 'Mandatory evidence set present across preceding checklist items.'
          : 'Mandatory evidence set incomplete.',
        unknowns,
        activeEvidenceIds: [],
        historicalEvidenceIds: [],
        voiceRecordIds: voiceRecords.map((v) => v.id),
        openChallengeIds: reqChallenges.map((c) => c.id),
        contradictionIds: reqContradictions.map((c) => c.id),
        ruleNotes: [`Rule ${req.id}: Final confirmation requires all mandatory evidence items resolved to SUPPORTED.`],
        rationale,
      });
      continue;
    }

    const requiredVisualOrDoc = req.requiredEvidenceTypes.filter(
      (t): t is 'photo' | 'document' => t === 'photo' || t === 'document'
    );
    const matchingMedia = activeEvidence.filter((e) =>
      requiredVisualOrDoc.length > 0
        ? requiredVisualOrDoc.includes(e.type as 'photo' | 'document')
        : e.type === 'photo' || e.type === 'document'
    );
    const missingRequiredMediaTypes = requiredVisualOrDoc.filter(
      (reqType) => !activeEvidence.some((e) => e.type === reqType)
    );
    const hasMedia = matchingMedia.length > 0;
    const anyBlurredOrUnreadable = matchingMedia.some(
      (e) =>
        e.qualityAssessment.blurStatus === 'BLURRED' ||
        e.qualityAssessment.visibility === 'OBSCURED'
    );
    const anyIrrelevant = matchingMedia.some((e) => !e.qualityAssessment.relevantToRequirement);
    const anyUnavailable = matchingMedia.some((e) => e.processingStatus === 'PROCESSING_UNAVAILABLE');
    const anyMissingTarget = matchingMedia.some((e) => !e.qualityAssessment.targetObjectVisible);

    // Deterministic summaries
    const workerReportedSummary = hasVoice
      ? voiceRecords.map((v) => `"${v.rawTranscript}"`).join(' | ')
      : activeEvidence.some((e) => e.type === 'note')
        ? activeEvidence.filter((e) => e.type === 'note').map((e) => e.aiDescription).join(' | ')
        : 'No spoken or written observation recorded yet.';

    const extractedObs = voiceRecords.flatMap((v) => v.observations.map((o) => o.description));
    const systemExtractedSummary =
      extractedObs.length > 0
        ? extractedObs.join('; ')
        : matchingMedia.length > 0
          ? matchingMedia.map((e) => e.qualityAssessment.visualSummary || e.aiDescription).join('; ')
          : 'No structured observations extracted yet.';

    let status: ObservationStatus = 'NOT_STARTED';
    let uncertainty: UncertaintyLevel = 'HIGH';
    let evidenceSupportedSummary = 'No supporting evidence verified yet.';
    let rationale = '';

    // Deterministic decision ladder (strict: AI cannot override)
    if (reqContradictions.length > 0) {
      status = reqContradictions.some((c) => c.status === 'ESCALATED_TO_REVIEWER')
        ? 'REQUIRES_EXPERT_REVIEW'
        : 'CONTRADICTORY';
      uncertainty = 'HIGH';
      evidenceSupportedSummary = `Cross-modal conflict detected across ${reqContradictions.length} active record(s). System will not auto-resolve.`;
      rationale = 'Spoken observation and uploaded evidence show an unresolved contradiction.';
      unknowns.push('Which source accurately reflects current physical equipment state.');
      ruleNotes.push('Deterministic Rule: Conflicts never auto-resolve to SUPPORTED.');
    } else if (!hasVoice && !hasMedia && activeEvidence.length === 0) {
      status = req.mandatory ? 'MISSING' : 'NOT_STARTED';
      uncertainty = 'INDETERMINATE';
      evidenceSupportedSummary = 'Required evidence has not been submitted.';
      rationale = req.mandatory
        ? 'Mandatory checklist item is missing required observation and/or evidence.'
        : 'Item not yet started.';
      unknowns.push(`Missing ${req.requiredEvidenceTypes.join(', ')}.`);
      ruleNotes.push('Deterministic Rule: Mandatory requirement cannot progress without evidence.');
    } else if (hasMedia && anyUnavailable) {
      status = 'UNCLEAR';
      uncertainty = 'INDETERMINATE';
      evidenceSupportedSummary = 'Media preserved, but automated vision assessment is unavailable.';
      rationale = 'Evidence uploaded safely with PROCESSING_UNAVAILABLE; retry or expert review required.';
      unknowns.push('Automated image clarity and relevance check not completed.');
      ruleNotes.push('Reliability Rule: Never fabricate an assessment when vision processing fails.');
    } else if (hasMedia && (anyBlurredOrUnreadable || anyMissingTarget || anyIrrelevant)) {
      status = 'UNCLEAR';
      uncertainty = 'HIGH';
      const reasons: string[] = [];
      if (anyBlurredOrUnreadable) reasons.push('blurred/obscured clarity');
      if (anyMissingTarget) reasons.push('target object or label not clearly visible');
      if (anyIrrelevant) reasons.push('evidence appears unrelated to requested requirement');
      evidenceSupportedSummary = `Uploaded evidence flagged as insufficient (${reasons.join(', ')}).`;
      rationale = 'Visual clarity or relevance check did not meet task-pack evidence requirements. Retake requested.';
      unknowns.push('Unreadable or incomplete visual evidence prevents checklist verification.');
      ruleNotes.push('Quality Rule: Blurred or irrelevant media must remain UNCLEAR and trigger a challenge.');

      // Generate deterministic challenge if none open for latest bad evidence
      const latestBad = matchingMedia.find(
        (e) =>
          e.qualityAssessment.blurStatus === 'BLURRED' ||
          e.qualityAssessment.visibility === 'OBSCURED' ||
          !e.qualityAssessment.targetObjectVisible ||
          !e.qualityAssessment.relevantToRequirement
      );
      if (
        latestBad &&
        !reqChallenges.some((c) => c.evidenceReferenceId === latestBad.id)
      ) {
        autoChallenges.push({
          id: makeChallengeId(task.id, req.id, latestBad.id),
          taskId: task.id,
          requirementId: req.id,
          category: anyIrrelevant ? 'IRRELEVANT_EVIDENCE' : anyBlurredOrUnreadable ? 'UNREADABLE_EVIDENCE' : 'INSUFFICIENT_EVIDENCE',
          workerStatement: hasVoice ? voiceRecords[voiceRecords.length - 1].rawTranscript : 'Submitted evidence for requirement.',
          evidenceReferenceId: latestBad.id,
          reason: anyIrrelevant
            ? `Uploaded image (${latestBad.filename}) does not appear relevant to "${req.title}".`
            : `Uploaded evidence (${latestBad.filename}) lacks sufficient clarity or visibility to inspect "${req.title}".`,
          requestedAction: `Please capture a closer, well-lit, focused photograph for ${req.id} (${req.title}). Previous evidence will be preserved in audit history.`,
          status: 'OPEN',
          createdAt: new Date().toISOString(),
        });
      }
    } else if (missingRequiredMediaTypes.length > 0) {
      // NEVER convert worker_reported (or wrong media type) into SUPPORTED without required evidence!
      status = hasVoice ? 'WORKER_REPORTED' : 'MISSING';
      uncertainty = 'HIGH';
      evidenceSupportedSummary = `Missing required ${missingRequiredMediaTypes.join(' / ')} evidence to satisfy ${req.id}.`;
      rationale = hasVoice
        ? 'Worker statement recorded, but mandatory visual/documentary evidence is still missing.'
        : `Mandatory ${missingRequiredMediaTypes.join(' / ')} evidence has not been uploaded.`;
      unknowns.push(`Required ${missingRequiredMediaTypes.join('/')} evidence has not been uploaded.`);
      ruleNotes.push('Core Rule: Required media types must all be present before marking SUPPORTED.');

      if (!reqChallenges.some((c) => c.category === 'MISSING_EVIDENCE')) {
        autoChallenges.push({
          id: makeChallengeId(task.id, req.id, `MISS_${missingRequiredMediaTypes.join('_')}`),
          taskId: task.id,
          requirementId: req.id,
          category: 'MISSING_EVIDENCE',
          workerStatement: hasVoice ? voiceRecords[voiceRecords.length - 1].rawTranscript : 'No worker statement recorded.',
          reason: `The task pack requires supporting ${missingRequiredMediaTypes.join(' / ')} evidence for ${req.id}.`,
          requestedAction: `Upload a clear ${missingRequiredMediaTypes.join(' or ')} showing ${req.title.toLowerCase()}.`,
          status: 'OPEN',
          createdAt: new Date().toISOString(),
        });
      }
    } else if (req.requiresVoiceObservation && !hasVoice && hasMedia) {
      status = 'PARTIALLY_SUPPORTED';
      uncertainty = 'MEDIUM';
      evidenceSupportedSummary = `Visual evidence (${matchingMedia.length} file) meets clarity check, awaiting worker spoken observation.`;
      rationale = 'Supporting evidence uploaded clearly, but required worker verbal observation is still missing.';
      unknowns.push('Worker verbal observation has not been recorded.');
      ruleNotes.push('Completeness Rule: Voice + Visual requirement remains PARTIALLY_SUPPORTED until both are present.');
    } else if (hasUncertainSpeech) {
      status = 'PARTIALLY_SUPPORTED';
      uncertainty = 'MEDIUM';
      evidenceSupportedSummary = 'Supporting media present, but spoken transcript contains uncertain terminology.';
      rationale = 'Critical terms from worker speech need explicit confirmation before marking supported.';
      unknowns.push('Confirm uncertain spoken terms preserved in transcript.');
      ruleNotes.push('Speech Rule: Never silently confirm uncertain speech.');
    } else if (reqChallenges.length > 0) {
      status = 'PARTIALLY_SUPPORTED';
      uncertainty = 'MEDIUM';
      evidenceSupportedSummary = `${reqChallenges.length} active evidence challenge(s) still open.`;
      rationale = 'Open evidence challenges must be addressed or reviewed before moving to SUPPORTED.';
      unknowns.push('Pending resolution of open evidence challenge(s).');
    } else {
      // Required media is clear & relevant, voice present if required, no open challenges or contradictions
      const hasSlightBlur = matchingMedia.some((e) => e.qualityAssessment.blurStatus === 'SLIGHT_BLUR');
      const hasDimLight = matchingMedia.some((e) => e.qualityAssessment.lighting === 'DIM');
      if (hasSlightBlur || hasDimLight) {
        status = 'PARTIALLY_SUPPORTED';
        uncertainty = 'MEDIUM';
        evidenceSupportedSummary = 'Target appears visible, though slight blur or dim lighting limits readability.';
        rationale = 'Consider capturing a sharper image if reviewers need fine label details.';
        unknowns.push('Minor visual quality limitation noted.');
      } else {
        status = 'SUPPORTED';
        uncertainty = 'LOW';
        evidenceSupportedSummary = matchingMedia.length > 0
          ? `Supported by ${matchingMedia.length} clear, relevant evidence file(s)${hasVoice ? ' and recorded worker observation' : ''}.`
          : 'Observation recorded per task-pack requirements.';
        rationale = 'Checklist evidence completeness criteria satisfied for demonstration review (not engineering certification).';
        ruleNotes.push('Deterministic Rule: All required evidence types present with acceptable visual clarity.');
      }
    }

    if (matchingMedia.length > 0) {
      matchingMedia.forEach((m) => {
        m.qualityAssessment.limitations.forEach((lim) => {
          if (!unknowns.includes(lim)) unknowns.push(lim);
        });
      });
    }

    evaluations.push({
      requirementId: req.id,
      title: req.title,
      status,
      uncertaintyLevel: uncertainty,
      workerReportedSummary,
      systemExtractedSummary,
      evidenceSupportedSummary,
      unknowns,
      activeEvidenceIds: activeEvidence.map((e) => e.id),
      historicalEvidenceIds: historicalEvidence.map((e) => e.id),
      voiceRecordIds: voiceRecords.map((v) => v.id),
      openChallengeIds: reqChallenges.map((c) => c.id),
      contradictionIds: reqContradictions.map((c) => c.id),
      ruleNotes,
      rationale,
    });
  }

  // Restore original task-pack requirement order in output evaluations
  const orderMap = new Map(taskPack.requirements.map((r, i) => [r.id, i]));
  evaluations.sort((a, b) => (orderMap.get(a.requirementId) ?? 999) - (orderMap.get(b.requirementId) ?? 999));

  // Deterministic workflow status calculation
  const anyConflictOrEscalation = evaluations.some(
    (e) => e.status === 'CONTRADICTORY' || e.status === 'REQUIRES_EXPERT_REVIEW'
  );
  const anyOpenChallenge = task.challenges.some((c) => c.status === 'OPEN');
  const nonSummaryEvals = evaluations.filter((e) => !confirmationReqIds.has(e.requirementId));
  const anyMissingOrUnclear = nonSummaryEvals.some(
    (e) =>
      e.status === 'MISSING' ||
      e.status === 'UNCLEAR' ||
      e.status === 'WORKER_REPORTED' ||
      e.status === 'PARTIALLY_SUPPORTED'
  );
  const allNonSummarySupported = nonSummaryEvals.every((e) => e.status === 'SUPPORTED');

  let workflowStatus: WorkflowStatus = 'INCOMPLETE';
  if (anyConflictOrEscalation) {
    workflowStatus = 'REVIEW_REQUIRED';
  } else if (allNonSummarySupported && task.workerConfirmed && !anyOpenChallenge) {
    workflowStatus = 'READY_FOR_EXPERT_REVIEW';
  } else if (anyMissingOrUnclear || anyOpenChallenge) {
    workflowStatus = 'AWAITING_EVIDENCE';
  } else {
    workflowStatus = 'INCOMPLETE';
  }

  return { evaluations, workflowStatus, autoChallenges };
}

export function buildEvidenceDependencyGraph(
  task: InspectionTask,
  taskPack: TaskPack
): GraphPayload {
  const nodes: GraphPayload['nodes'] = [];
  const edges: GraphPayload['edges'] = [];

  const rowGap = 155;
  let yOffset = 30;

  taskPack.requirements.forEach((req: ChecklistRequirement) => {
    const evalItem = task.evaluations.find((e) => e.requirementId === req.id);
    const reqNodeId = `req-${req.id}`;

    nodes.push({
      id: reqNodeId,
      type: 'fieldNode',
      position: { x: 20, y: yOffset },
      data: {
        id: req.id,
        nodeType: 'requirement',
        title: `${req.id}: ${req.title}`,
        subtitle: req.mandatory ? 'Mandatory requirement' : 'Optional',
        status: evalItem?.status ?? 'NOT_STARTED',
        detail: req.description,
      },
    });

    const reqVoices = task.voiceRecords.filter((v) => v.requirementId === req.id);
    const reqEvidences = task.evidence.filter((e) => e.requirementId === req.id);
    const reqChallenges = task.challenges.filter((c) => c.requirementId === req.id);
    const reqContradictions = task.contradictions.filter((c) => c.requirementId === req.id);

    const middleItemsCount = Math.max(1, reqVoices.length + reqEvidences.length);
    let midY = yOffset - ((middleItemsCount - 1) * 70) / 2;

    if (reqVoices.length === 0 && reqEvidences.length === 0) {
      const missNodeId = `miss-${req.id}`;
      nodes.push({
        id: missNodeId,
        type: 'fieldNode',
        position: { x: 340, y: yOffset },
        data: {
          id: 'NONE',
          nodeType: 'evidence',
          title: 'No evidence submitted',
          subtitle: `Requires ${req.requiredEvidenceTypes.join(', ')}`,
          status: 'MISSING',
        },
      });
      edges.push({
        id: `e-${reqNodeId}-${missNodeId}`,
        source: reqNodeId,
        target: missNodeId,
        label: 'Missing',
        style: { stroke: '#DC2626', strokeDasharray: '5 4' },
      });
      edges.push({
        id: `e-${missNodeId}-out-${req.id}`,
        source: missNodeId,
        target: `out-${req.id}`,
        style: { stroke: '#DC2626' },
      });
    } else {
      reqVoices.forEach((v: VoiceRecord) => {
        const vId = `voice-${v.id}`;
        nodes.push({
          id: vId,
          type: 'fieldNode',
          position: { x: 340, y: midY },
          data: {
            id: v.id,
            nodeType: 'voice',
            title: `Voice ${v.id}`,
            subtitle: v.rawTranscript.slice(0, 48) + (v.rawTranscript.length > 48 ? '…' : ''),
            status: v.uncertainSpeechDetected ? 'UNCLEAR' : 'WORKER_REPORTED',
            detail: v.rawTranscript,
          },
        });
        edges.push({
          id: `e-${reqNodeId}-${vId}`,
          source: reqNodeId,
          target: vId,
          label: v.language,
          style: { stroke: '#464E59' },
        });
        edges.push({
          id: `e-${vId}-out-${req.id}`,
          source: vId,
          target: `out-${req.id}`,
          style: { stroke: v.uncertainSpeechDetected ? '#D97706' : '#464E59' },
        });
        midY += 95;
      });

      reqEvidences.forEach((ev: EvidenceItem) => {
        const eId = `ev-${ev.id}`;
        const isHist = !ev.isActive;
        nodes.push({
          id: eId,
          type: 'fieldNode',
          position: { x: 340, y: midY },
          data: {
            id: ev.id,
            nodeType: isHist ? 'historical_evidence' : 'evidence',
            title: `${ev.type === 'document' ? 'Doc' : 'Photo'} ${ev.id}${isHist ? ' (Superseded)' : ''}`,
            subtitle: ev.filename,
            status: isHist
              ? 'SUPERSEDED'
              : ev.processingStatus === 'PROCESSING_UNAVAILABLE'
                ? 'PROCESSING_UNAVAILABLE'
                : ev.qualityAssessment.blurStatus === 'BLURRED'
                  ? 'UNCLEAR'
                  : 'EVIDENCE_SUBMITTED',
            detail: ev.aiDescription,
          },
        });
        edges.push({
          id: `e-${reqNodeId}-${eId}`,
          source: reqNodeId,
          target: eId,
          label: isHist ? 'History' : ev.qualityAssessment.blurStatus === 'BLURRED' ? 'Blurry' : 'Linked',
          style: {
            stroke: isHist ? '#9CA3AF' : ev.qualityAssessment.blurStatus === 'BLURRED' ? '#EA580C' : '#16A34A',
            ...(isHist ? { strokeDasharray: '4 4' } : {}),
          },
        });
        edges.push({
          id: `e-${eId}-out-${req.id}`,
          source: eId,
          target: `out-${req.id}`,
          style: {
            stroke: isHist ? '#9CA3AF' : ev.qualityAssessment.blurStatus === 'BLURRED' ? '#EA580C' : '#16A34A',
          },
        });
        midY += 95;
      });
    }

    // Challenges / contradictions column
    let flagY = yOffset;
    reqChallenges.forEach((ch: EvidenceChallenge) => {
      const cId = `ch-${ch.id}`;
      nodes.push({
        id: cId,
        type: 'fieldNode',
        position: { x: 670, y: flagY },
        data: {
          id: ch.id,
          nodeType: 'challenge',
          title: `Challenge: ${ch.category.replace(/_/g, ' ')}`,
          subtitle: ch.status,
          status: ch.status === 'OPEN' ? 'UNCLEAR' : 'SUPPORTED',
          detail: ch.reason,
        },
      });
      if (ch.evidenceReferenceId) {
        edges.push({
          id: `e-ev-${ch.evidenceReferenceId}-${cId}`,
          source: `ev-${ch.evidenceReferenceId}`,
          target: cId,
          animated: ch.status === 'OPEN',
          style: { stroke: '#EA580C' },
        });
      } else {
        edges.push({
          id: `e-${reqNodeId}-${cId}`,
          source: reqNodeId,
          target: cId,
          animated: ch.status === 'OPEN',
          style: { stroke: '#EA580C' },
        });
      }
      edges.push({
        id: `e-${cId}-out-${req.id}`,
        source: cId,
        target: `out-${req.id}`,
        style: { stroke: '#EA580C' },
      });
      flagY += 95;
    });

    reqContradictions.forEach((ct: ContradictionRecord) => {
      const ctId = `ct-${ct.id}`;
      nodes.push({
        id: ctId,
        type: 'fieldNode',
        position: { x: 670, y: flagY },
        data: {
          id: ct.id,
          nodeType: 'contradiction',
          title: 'Cross-Modal Conflict',
          subtitle: ct.status.replace(/_/g, ' '),
          status: 'CONTRADICTORY',
          detail: ct.explanation,
        },
      });
      if (ct.voiceRecordId) {
        edges.push({
          id: `e-voice-${ct.voiceRecordId}-${ctId}`,
          source: `voice-${ct.voiceRecordId}`,
          target: ctId,
          animated: ct.status !== 'RESOLVED_BY_REVIEWER',
          label: 'Conflicts',
          style: { stroke: '#DC2626' },
        });
      }
      if (ct.evidenceId) {
        edges.push({
          id: `e-ev-${ct.evidenceId}-${ctId}`,
          source: `ev-${ct.evidenceId}`,
          target: ctId,
          animated: ct.status !== 'RESOLVED_BY_REVIEWER',
          label: 'Conflicts',
          style: { stroke: '#DC2626' },
        });
      }
      edges.push({
        id: `e-${ctId}-out-${req.id}`,
        source: ctId,
        target: `out-${req.id}`,
        style: { stroke: '#DC2626' },
      });
      flagY += 95;
    });

    // Outcome node
    const outNodeId = `out-${req.id}`;
    nodes.push({
      id: outNodeId,
      type: 'fieldNode',
      position: { x: 990, y: yOffset },
      data: {
        id: `${req.id}-EVAL`,
        nodeType: 'outcome',
        title: (evalItem?.status ?? 'NOT_STARTED').replace(/_/g, ' '),
        subtitle: `Uncertainty: ${evalItem?.uncertaintyLevel ?? 'INDETERMINATE'}`,
        status: evalItem?.status ?? 'NOT_STARTED',
        detail: evalItem?.rationale,
      },
    });

    const verticalSpan = Math.max(rowGap, middleItemsCount * 95 + 20, (reqChallenges.length + reqContradictions.length) * 95 + 20);
    yOffset += verticalSpan;
  });

  return { nodes, edges };
}

export function getStatusLabel(status: string): string {
  return status.replace(/_/g, ' ');
}

export function getStatusColors(status: string): { text: string; bg: string; border: string } {
  switch (status) {
    case 'SUPPORTED':
    case 'READY_FOR_EXPERT_REVIEW':
    case 'ADDRESSED':
    case 'RESOLVED_BY_REVIEWER':
      return { text: 'text-emerald-800', bg: 'bg-emerald-50', border: 'border-emerald-200' };
    case 'PARTIALLY_SUPPORTED':
    case 'AWAITING_EVIDENCE':
    case 'PENDING':
    case 'WORKER_REPORTED':
    case 'EVIDENCE_SUBMITTED':
      return { text: 'text-amber-800', bg: 'bg-amber-50', border: 'border-amber-200' };
    case 'UNCLEAR':
    case 'OPEN':
    case 'PROCESSING_UNAVAILABLE':
      return { text: 'text-orange-800', bg: 'bg-orange-50', border: 'border-orange-200' };
    case 'MISSING':
    case 'CONTRADICTORY':
    case 'REQUIRES_EXPERT_REVIEW':
    case 'REVIEW_REQUIRED':
    case 'CONFLICT_UNRESOLVED':
    case 'ESCALATED_TO_REVIEWER':
    case 'ESCALATED':
      return { text: 'text-red-800', bg: 'bg-red-50', border: 'border-red-200' };
    default:
      return { text: 'text-slate-700', bg: 'bg-slate-100', border: 'border-slate-200' };
  }
}
