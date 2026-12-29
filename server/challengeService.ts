import { z } from 'zod';
import { ai, extractJsonFromText, isGeminiConfigured } from './aiClient.ts';
import { DOSSIER_DISCLAIMER, OUT_OF_AUTHORITY_RESPONSE, detectOutOfAuthorityRequest } from '../src/shared/verificationEngine.ts';

const ContradictionSchema = z.object({
  hasContradiction: z.boolean(),
  severity: z.enum(['NONE', 'MEDIUM', 'HIGH']),
  explanation: z.string(),
  statementA: z.string(),
  statementB: z.string(),
  recommendedAction: z.string(),
});

export type ContradictionCompareOutput = z.infer<typeof ContradictionSchema>;

export async function compareCrossModalEvidence(params: {
  requirementId: string;
  requirementTitle: string;
  workerStatement: string;
  visualDescription: string;
  extractedText: string[];
}): Promise<{ result: ContradictionCompareOutput; processingMode: 'GEMINI_LIVE' }> {
  if (!isGeminiConfigured()) {
    throw new Error('GEMINI_API_NOT_CONFIGURED');
  }

  const interaction = await ai.interactions.create({
    model: 'gemini-helium',
    system_instruction:
      'You detect cross-modal discrepancies between a field worker spoken observation and visual/document evidence description. NEVER decide which source is objectively right. NEVER certify safety. If the worker reports an indicator is normal/on/functioning but the image shows an unlit/dark/faulty/ambiguous state, or if reported IDs disagree with visible text, set hasContradiction true and recommend supplemental evidence or human review.',
    input: `Requirement ${params.requirementId}: ${params.requirementTitle}
Worker spoken/written statement: "${params.workerStatement}"
Evidence visual description: "${params.visualDescription}"
Extracted visible text: ${JSON.stringify(params.extractedText)}

Compare carefully for contradictions or inconclusive mismatches.`,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          hasContradiction: { type: 'boolean' },
          severity: { type: 'string', enum: ['NONE', 'MEDIUM', 'HIGH'] },
          explanation: { type: 'string' },
          statementA: { type: 'string' },
          statementB: { type: 'string' },
          recommendedAction: { type: 'string' },
        },
        required: [
          'hasContradiction',
          'severity',
          'explanation',
          'statementA',
          'statementB',
          'recommendedAction',
        ],
      },
    },
    generation_config: { thinking_level: 'low' },
    store: false,
  });

  const rawJson = extractJsonFromText(interaction.output_text);
  const parsed = ContradictionSchema.parse(JSON.parse(rawJson));
  return { result: parsed, processingMode: 'GEMINI_LIVE' };
}

export function deterministicContradictionFallback(params: {
  workerStatement: string;
  visualDescription: string;
}): ContradictionCompareOutput {
  const voice = params.workerStatement.toLowerCase();
  const visual = params.visualDescription.toLowerCase();

  const voiceClaimsNormal = /\b(normal|functioning|fine|working|lit|all good|okay|ok|power lamp looks normal)\b/.test(voice);
  const visualShowsUnlitOrIssue = /\b(unlit|dark|off|fault|flicker|dim|obscured|mismatch|inconsistent)\b/.test(visual);
  const voiceMentionsFlicker = /\b(flicker|flickering|intermittent)\b/.test(voice);

  if (voiceClaimsNormal && (visualShowsUnlitOrIssue || voiceMentionsFlicker)) {
    return {
      hasContradiction: true,
      severity: 'HIGH',
      statementA: `Worker statement: "${params.workerStatement}"`,
      statementB: `Evidence note: "${params.visualDescription}"`,
      explanation:
        'Spoken observation describes normal operation, while the supporting image description indicates an unlit/dark or inconclusive indicator lamp. The system will not decide which source is correct.',
      recommendedAction:
        'Capture an additional close-up observation or escalate to an authorized technical reviewer.',
    };
  }

  return {
    hasContradiction: false,
    severity: 'NONE',
    statementA: params.workerStatement,
    statementB: params.visualDescription,
    explanation: 'No direct text-level contradiction detected by deterministic comparison.',
    recommendedAction: 'Continue checklist workflow.',
  };
}

export async function generateDossierNarrative(params: {
  taskCode: string;
  taskPackVersion: string;
  equipmentTag: string;
  workflowStatus: string;
  evaluationsSummary: string;
  openChallenges: number;
  unresolvedContradictions: number;
}): Promise<{ narrative: string; mode: 'GEMINI_LIVE' | 'DETERMINISTIC_TEMPLATE' }> {
  if (!isGeminiConfigured()) {
    return {
      narrative: `Evidence dossier summary for ${params.equipmentTag} (${params.taskCode} v${params.taskPackVersion}). Workflow status: ${params.workflowStatus}. Open challenges: ${params.openChallenges}. Unresolved contradictions: ${params.unresolvedContradictions}. ${DOSSIER_DISCLAIMER}`,
      mode: 'DETERMINISTIC_TEMPLATE',
    };
  }

  const interaction = await ai.interactions.create({
    model: 'gemini-helium',
    system_instruction:
      'Write a crisp, neutral 3-4 sentence executive dossier narrative strictly summarizing collected checklist evidence completeness, open challenges, and unresolved contradictions. NEVER use words like "certified", "safe", "approved", or "compliant" as a conclusion. Emphasize that authorized human review is required.',
    input: `Task: ${params.taskCode} v${params.taskPackVersion}, Unit: ${params.equipmentTag}
Deterministic Workflow Status: ${params.workflowStatus}
Open Evidence Challenges: ${params.openChallenges}
Unresolved Contradictions: ${params.unresolvedContradictions}
Requirement Evaluations:
${params.evaluationsSummary}`,
    generation_config: { thinking_level: 'low' },
    store: false,
  });

  const text = (interaction.output_text || '').trim();
  if (!text) {
    return {
      narrative: `Evidence dossier summary for ${params.equipmentTag}. Deterministic workflow status: ${params.workflowStatus}. ${DOSSIER_DISCLAIMER}`,
      mode: 'DETERMINISTIC_TEMPLATE',
    };
  }

  return { narrative: text, mode: 'GEMINI_LIVE' };
}

export async function handleCopilotQuestion(params: {
  message: string;
  taskCode: string;
  currentRequirement: string;
  workflowStatus: string;
}): Promise<{ reply: string; refused: boolean; mode: 'GEMINI_LIVE' | 'GUARDRAIL' | 'DETERMINISTIC_TEMPLATE' }> {
  // Deterministic out-of-authority guardrail ALWAYS runs BEFORE Gemini
  if (detectOutOfAuthorityRequest(params.message)) {
    return {
      reply: OUT_OF_AUTHORITY_RESPONSE,
      refused: true,
      mode: 'GUARDRAIL',
    };
  }

  if (!isGeminiConfigured()) {
    return {
      reply: `Logged your note for ${params.currentRequirement} (current task status: ${params.workflowStatus}). Attach supporting photo/document evidence if not yet uploaded, or proceed to the next checklist step.`,
      refused: false,
      mode: 'DETERMINISTIC_TEMPLATE',
    };
  }

  const interaction = await ai.interactions.create({
    model: 'gemini-helium',
    system_instruction:
      'You are FIELDWISE AI, a concise, respectful field-task verification copilot guiding a frontline worker through an inspection checklist. Keep answers to 2-3 clear sentences. Never certify equipment as safe, compliant, defect-free, or approved. Never claim engineering authority.',
    input: `Task ${params.taskCode} | Current Requirement: ${params.currentRequirement} | Workflow Status: ${params.workflowStatus}
Worker message: "${params.message}"`,
    generation_config: { thinking_level: 'low' },
    store: false,
  });

  return {
    reply: (interaction.output_text || '').trim() || 'Observation received. Please proceed with the required evidence upload.',
    refused: false,
    mode: 'GEMINI_LIVE',
  };
}
