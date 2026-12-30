export type UserRole = 'worker' | 'supervisor' | 'reviewer' | 'admin';

export type ObservationStatus =
  | 'NOT_STARTED'
  | 'PENDING'
  | 'WORKER_REPORTED'
  | 'EVIDENCE_SUBMITTED'
  | 'SUPPORTED'
  | 'PARTIALLY_SUPPORTED'
  | 'UNCLEAR'
  | 'MISSING'
  | 'CONTRADICTORY'
  | 'REQUIRES_EXPERT_REVIEW';

export type WorkflowStatus =
  | 'INCOMPLETE'
  | 'AWAITING_EVIDENCE'
  | 'READY_FOR_EXPERT_REVIEW'
  | 'REVIEW_REQUIRED';

export type EvidenceType = 'photo' | 'document' | 'voice_transcript' | 'note';

export type ChallengeCategory =
  | 'MISSING_EVIDENCE'
  | 'UNREADABLE_EVIDENCE'
  | 'IRRELEVANT_EVIDENCE'
  | 'INSUFFICIENT_EVIDENCE'
  | 'CONFLICTING_EVIDENCE'
  | 'UNCONFIRMED_OBSERVATION';

export type ChallengeStatus = 'OPEN' | 'ADDRESSED' | 'ESCALATED' | 'DISMISSED_BY_REVIEWER';

export type UncertaintyLevel = 'LOW' | 'MEDIUM' | 'HIGH' | 'INDETERMINATE';

export type ProcessingStatus = 'PROCESSED' | 'PROCESSING' | 'PROCESSING_UNAVAILABLE' | 'SIMULATED_LOCAL';

export type SupportedLanguage = 'en-US' | 'ta-IN' | 'hi-IN' | 'ta-en' | 'hi-en';

export type DataOrigin = 'LIVE' | 'SIMULATED';

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  role: UserRole;
  language: SupportedLanguage;
  facility: string;
  notificationsEnabled: boolean;
  isDemoUser?: boolean;
}

export interface ValidationRule {
  id: string;
  label: string;
  description: string;
  type: 'MANDATORY_EVIDENCE' | 'CLARITY_THRESHOLD' | 'VOICE_AND_VISUAL' | 'CONFIRMATION_REQUIRED' | 'ESCALATE_ON_CONFLICT';
  targetRequirementId: string;
  fictionalDemoRule: boolean;
}

export interface ChecklistRequirement {
  id: string; // e.g., R01
  title: string;
  description: string;
  promptQuestion: string;
  mandatory: boolean;
  requiredEvidenceTypes: EvidenceType[];
  requiresVoiceObservation: boolean;
  qualityChecks: string[];
  escalationCondition: string;
}

export interface TaskPack {
  id: string;
  code: string; // FW-INS-001
  version: string; // 1.2.0
  title: string;
  domain: string;
  description: string;
  disclaimer: string;
  active: boolean;
  isDemonstrationPack: boolean;
  createdAt: string;
  updatedAt: string;
  requirements: ChecklistRequirement[];
  validationRules: ValidationRule[];
}

export interface VoiceObservationItem {
  id: string;
  description: string;
  source: 'voice' | 'text';
  status: 'worker_reported' | 'confirmed_by_worker' | 'needs_clarification';
  technicalTerms: string[];
  uncertainTerms: string[];
  requirementId: string;
}

export interface VoiceRecord {
  id: string;
  taskId: string;
  requirementId: string;
  language: SupportedLanguage;
  detectedLanguage?: string;
  rawTranscript: string;
  correctedTranscript?: string;
  audioUrl?: string; // blob/data url for replay in session
  observations: VoiceObservationItem[];
  uncertainSpeechDetected: boolean;
  clarificationPrompt?: string;
  processingMode: 'GEMINI_LIVE' | 'SIMULATED_LOCAL' | 'PROCESSING_UNAVAILABLE';
  timestamp: string;
  dataOrigin: DataOrigin;
}

export interface ImageQualityAssessment {
  blurStatus: 'SHARP' | 'SLIGHT_BLUR' | 'BLURRED' | 'NOT_APPLICABLE';
  visibility: 'CLEAR' | 'PARTIAL' | 'OBSCURED' | 'NOT_APPLICABLE';
  lighting: 'ADEQUATE' | 'DIM' | 'HARSH_GLARE' | 'NOT_APPLICABLE';
  targetObjectVisible: boolean;
  relevantToRequirement: boolean;
  extractedText: string[];
  visualSummary: string;
  limitations: string[];
}

export interface EvidenceItem {
  id: string;
  taskId: string;
  requirementId: string;
  type: EvidenceType;
  filename: string;
  mimeType: string;
  fileSizeBytes: number;
  previewUrl: string; // local asset path or data URL / object URL
  uploadedAt: string;
  processingStatus: ProcessingStatus;
  aiDescription: string;
  qualityAssessment: ImageQualityAssessment;
  sourceReference: string;
  supersededById?: string;
  replacesEvidenceId?: string;
  isActive: boolean;
  dataOrigin: DataOrigin;
  contentSha256?: string;
}

export interface EvidenceChallenge {
  id: string;
  taskId: string;
  requirementId: string;
  category: ChallengeCategory;
  workerStatement: string;
  evidenceReferenceId?: string;
  reason: string;
  requestedAction: string;
  status: ChallengeStatus;
  createdAt: string;
  resolvedAt?: string;
  resolutionNote?: string;
}

export interface ContradictionRecord {
  id: string;
  taskId: string;
  requirementId: string;
  voiceRecordId?: string;
  evidenceId?: string;
  statementA: string;
  sourceA: string;
  statementB: string;
  sourceB: string;
  severity: 'HIGH' | 'MEDIUM';
  explanation: string;
  status: 'CONFLICT_UNRESOLVED' | 'ESCALATED_TO_REVIEWER' | 'RESOLVED_BY_REVIEWER';
  createdAt: string;
  resolutionNote?: string;
}

export interface RequirementEvaluation {
  requirementId: string;
  title: string;
  status: ObservationStatus;
  uncertaintyLevel: UncertaintyLevel;
  workerReportedSummary: string;
  systemExtractedSummary: string;
  evidenceSupportedSummary: string;
  unknowns: string[];
  activeEvidenceIds: string[];
  historicalEvidenceIds: string[];
  voiceRecordIds: string[];
  openChallengeIds: string[];
  contradictionIds: string[];
  ruleNotes: string[];
  rationale: string;
}

export interface ChatMessage {
  id: string;
  role: 'assistant' | 'worker' | 'system';
  text: string;
  requirementId?: string;
  timestamp: string;
  kind?: 'prompt' | 'challenge' | 'refusal' | 'confirmation' | 'analysis' | 'observation';
  meta?: Record<string, string>;
}

export interface ReviewComment {
  id: string;
  authorId: string;
  authorName: string;
  authorRole: UserRole;
  comment: string;
  action: 'COMMENT' | 'REQUEST_EVIDENCE' | 'MAINTAIN_CHALLENGE' | 'RESOLVE_CHALLENGE' | 'MARK_REVIEWED';
  targetId?: string;
  timestamp: string;
}

export interface AuditLogEntry {
  id: string;
  taskId?: string;
  actorId: string;
  actorName: string;
  actorRole: UserRole;
  action: string;
  details: string;
  timestamp: string;
  dataOrigin: DataOrigin;
}

export interface InspectionTask {
  id: string;
  taskCode: string; // e.g., FW-INS-001
  taskPackId: string;
  taskPackVersion: string;
  title: string;
  equipmentTag: string;
  facilityLocation: string;
  workerId: string;
  workerName: string;
  language: SupportedLanguage;
  currentStageIndex: number;
  workflowStatus: WorkflowStatus;
  workerConfirmed: boolean;
  createdAt: string;
  updatedAt: string;
  completedAt?: string;
  evidence: EvidenceItem[];
  voiceRecords: VoiceRecord[];
  challenges: EvidenceChallenge[];
  contradictions: ContradictionRecord[];
  messages: ChatMessage[];
  evaluations: RequirementEvaluation[];
  reviewerComments: ReviewComment[];
  reviewedBy?: string;
  reviewedAt?: string;
  dataOrigin: DataOrigin;
  dossierId?: string;
  notes: string;
}

export interface QualityDossier {
  id: string;
  dossierNumber: string;
  taskId: string;
  taskCode: string;
  taskPackVersion: string;
  title: string;
  equipmentTag: string;
  facilityLocation: string;
  workerName: string;
  generatedAt: string;
  workflowStatus: WorkflowStatus;
  disclaimer: string;
  narrativeSummary: string;
  narrativeMode: 'GEMINI_LIVE' | 'DETERMINISTIC_TEMPLATE';
  evaluations: RequirementEvaluation[];
  evidence: EvidenceItem[];
  voiceRecords: VoiceRecord[];
  challenges: EvidenceChallenge[];
  contradictions: ContradictionRecord[];
  reviewerComments: ReviewComment[];
  reviewedBy?: string;
  reviewedAt?: string;
  dataOrigin: DataOrigin;
  provenanceDigest?: string;
  provenanceAlgorithm?: 'SHA-256';
  provenanceCanonicalAt?: string;
}

export interface DependencyGraphNodeData {
  [key: string]: unknown;
  id: string;
  nodeType: 'requirement' | 'voice' | 'evidence' | 'historical_evidence' | 'challenge' | 'contradiction' | 'outcome';
  title: string;
  subtitle: string;
  status: string;
  detail?: string;
}

export interface GraphPayload {
  nodes: Array<{
    id: string;
    type: string;
    position: { x: number; y: number };
    data: DependencyGraphNodeData;
  }>;
  edges: Array<{
    id: string;
    source: string;
    target: string;
    label?: string;
    animated?: boolean;
    style?: Record<string, string | number>;
  }>;
}
