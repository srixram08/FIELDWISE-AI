import type { QualityDossier } from './types.ts';

export type ProvenanceVerificationStatus = 'VERIFIED' | 'MODIFIED' | 'UNSEALED';

export interface ProvenanceVerificationResult {
  status: ProvenanceVerificationStatus;
  computedDigest: string;
  recordedDigest?: string;
  algorithm: 'SHA-256';
}

function stableSortValue(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(stableSortValue);
  }
  if (value !== null && typeof value === 'object') {
    const obj = value as Record<string, unknown>;
    const sorted: Record<string, unknown> = {};
    for (const key of Object.keys(obj).sort()) {
      if (obj[key] !== undefined) {
        sorted[key] = stableSortValue(obj[key]);
      }
    }
    return sorted;
  }
  return value;
}

/**
 * Produces a deterministic canonical JSON representation of a dossier's
 * immutable record fields (excluding the provenance digest fields themselves).
 */
export function canonicalizeDossierPayload(dossier: QualityDossier): string {
  const canonicalSubject = {
    dossierNumber: dossier.dossierNumber,
    taskId: dossier.taskId,
    taskCode: dossier.taskCode,
    taskPackVersion: dossier.taskPackVersion,
    title: dossier.title,
    equipmentTag: dossier.equipmentTag,
    facilityLocation: dossier.facilityLocation,
    workerName: dossier.workerName,
    generatedAt: dossier.generatedAt,
    workflowStatus: dossier.workflowStatus,
    disclaimer: dossier.disclaimer,
    narrativeSummary: dossier.narrativeSummary,
    narrativeMode: dossier.narrativeMode,
    dataOrigin: dossier.dataOrigin,
    reviewedBy: dossier.reviewedBy ?? null,
    reviewedAt: dossier.reviewedAt ?? null,
    evaluations: dossier.evaluations.map((e) => ({
      requirementId: e.requirementId,
      status: e.status,
      uncertaintyLevel: e.uncertaintyLevel,
      evidenceSupportedSummary: e.evidenceSupportedSummary,
      rationale: e.rationale,
      activeEvidenceIds: [...e.activeEvidenceIds].sort(),
      voiceRecordIds: [...e.voiceRecordIds].sort(),
    })),
    evidence: [...dossier.evidence]
      .sort((a, b) => a.id.localeCompare(b.id))
      .map((ev) => ({
        id: ev.id,
        requirementId: ev.requirementId,
        type: ev.type,
        filename: ev.filename,
        mimeType: ev.mimeType,
        fileSizeBytes: ev.fileSizeBytes,
        uploadedAt: ev.uploadedAt,
        processingStatus: ev.processingStatus,
        isActive: ev.isActive,
        supersededById: ev.supersededById ?? null,
        contentSha256: ev.contentSha256 ?? null,
        blurStatus: ev.qualityAssessment.blurStatus,
        visibility: ev.qualityAssessment.visibility,
        lighting: ev.qualityAssessment.lighting,
        targetObjectVisible: ev.qualityAssessment.targetObjectVisible,
        relevantToRequirement: ev.qualityAssessment.relevantToRequirement,
      })),
    voiceRecords: [...dossier.voiceRecords]
      .sort((a, b) => a.id.localeCompare(b.id))
      .map((v) => ({
        id: v.id,
        requirementId: v.requirementId,
        language: v.language,
        rawTranscript: v.rawTranscript,
        uncertainSpeechDetected: v.uncertainSpeechDetected,
        processingMode: v.processingMode,
        timestamp: v.timestamp,
      })),
    challenges: [...dossier.challenges]
      .sort((a, b) => a.id.localeCompare(b.id))
      .map((c) => ({
        id: c.id,
        requirementId: c.requirementId,
        category: c.category,
        status: c.status,
        reason: c.reason,
        evidenceReferenceId: c.evidenceReferenceId ?? null,
      })),
    contradictions: [...dossier.contradictions]
      .sort((a, b) => a.id.localeCompare(b.id))
      .map((ct) => ({
        id: ct.id,
        requirementId: ct.requirementId,
        severity: ct.severity,
        status: ct.status,
        statementA: ct.statementA,
        statementB: ct.statementB,
      })),
    reviewerComments: [...dossier.reviewerComments]
      .sort((a, b) => a.id.localeCompare(b.id))
      .map((rc) => ({
        id: rc.id,
        authorId: rc.authorId,
        authorRole: rc.authorRole,
        action: rc.action,
        comment: rc.comment,
        timestamp: rc.timestamp,
      })),
  };

  return JSON.stringify(stableSortValue(canonicalSubject));
}

/**
 * Computes a SHA-256 hex digest for a dossier using the standard Web Crypto API
 * (works identically in browsers and Node 20+).
 */
export async function computeDossierDigest(dossier: QualityDossier): Promise<string> {
  const canonical = canonicalizeDossierPayload(dossier);
  const bytes = new TextEncoder().encode(canonical);
  if (typeof globalThis === 'undefined' || !globalThis.crypto?.subtle) {
    throw new Error('Web Crypto SHA-256 is unavailable in this environment.');
  }
  const hashBuffer = await globalThis.crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function sealDossierProvenance(dossier: QualityDossier): Promise<QualityDossier> {
  const digest = await computeDossierDigest(dossier);
  return {
    ...dossier,
    provenanceDigest: digest,
    provenanceAlgorithm: 'SHA-256',
    provenanceCanonicalAt: new Date().toISOString(),
  };
}

export async function verifyDossierDigest(dossier: QualityDossier): Promise<ProvenanceVerificationResult> {
  const computedDigest = await computeDossierDigest(dossier);
  if (!dossier.provenanceDigest) {
    return {
      status: 'UNSEALED',
      computedDigest,
      algorithm: 'SHA-256',
    };
  }
  return {
    status: computedDigest === dossier.provenanceDigest ? 'VERIFIED' : 'MODIFIED',
    computedDigest,
    recordedDigest: dossier.provenanceDigest,
    algorithm: 'SHA-256',
  };
}
