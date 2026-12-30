import { auth } from './firebase.ts';

export interface HealthStatus {
  ok: boolean;
  geminiConfigured: boolean;
  services: {
    speechTranscription: string;
    visionAnalysis: string;
    verificationEngine: string;
  };
}

export interface AiTelemetrySnapshot {
  startedAt: string;
  totalCalls: number;
  totalCacheHits: number;
  totalFailures: number;
  totalRetries: number;
  endpoints: Array<{
    label: string;
    calls: number;
    successes: number;
    failures: number;
    retries: number;
    cacheHits: number;
    avgElapsedMs: number;
    maxElapsedMs: number;
    lastCallAt: string | null;
  }>;
}

async function buildRequestHeaders(): Promise<Record<string, string>> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  const currentUser = auth.currentUser;
  if (currentUser) {
    try {
      const token = await currentUser.getIdToken();
      headers.Authorization = `Bearer ${token}`;
      return headers;
    } catch {
      // Fall back to explicit demo header only if token fetch fails unexpectedly
    }
  }
  headers['X-Fieldwise-Demo'] = '1';
  return headers;
}

async function parseJsonSafe(res: Response): Promise<Record<string, unknown>> {
  const text = await res.text();
  if (!text) return {};
  try {
    return JSON.parse(text) as Record<string, unknown>;
  } catch {
    throw new Error(`Unexpected server response (${res.status}).`);
  }
}

export async function fetchHealth(): Promise<HealthStatus> {
  const res = await fetch('/api/health');
  if (!res.ok) throw new Error('Backend health check failed');
  return (await parseJsonSafe(res)) as unknown as HealthStatus;
}

export async function fetchAiMetrics(): Promise<AiTelemetrySnapshot> {
  const headers = await buildRequestHeaders();
  const res = await fetch('/api/metrics', { headers });
  if (!res.ok) throw new Error('AI telemetry unavailable');
  return (await parseJsonSafe(res)) as unknown as AiTelemetrySnapshot;
}

export async function transcribeAudioApi(params: {
  base64Audio: string;
  mimeType: string;
  languageHint?: string;
}): Promise<{ transcript: string; processingMode: 'GEMINI_LIVE' }> {
  const headers = await buildRequestHeaders();
  const res = await fetch('/api/speech/transcribe', {
    method: 'POST',
    headers,
    body: JSON.stringify(params),
  });
  const data = await parseJsonSafe(res);
  if (!res.ok) {
    throw new Error(String(data.error || 'Audio transcription failed'));
  }
  return data as unknown as { transcript: string; processingMode: 'GEMINI_LIVE' };
}

export async function interpretSpeechApi(params: {
  transcript: string;
  language: string;
  requirementId: string;
  requirementTitle: string;
  requirementDescription: string;
  allowLocalFallback?: boolean;
}) {
  const headers = await buildRequestHeaders();
  const res = await fetch('/api/speech/interpret', {
    method: 'POST',
    headers,
    body: JSON.stringify(params),
  });
  const data = await parseJsonSafe(res);
  if (!res.ok) {
    throw new Error(String(data.error || 'Speech interpretation failed'));
  }
  return data as unknown as {
    result: {
      detectedLanguage: string;
      cleanedEnglishMeaning: string;
      uncertainSpeechDetected: boolean;
      clarificationPrompt: string;
      observations: Array<{
        description: string;
        source: 'voice' | 'text';
        status: 'worker_reported' | 'needs_clarification';
        technicalTerms: string[];
        uncertainTerms: string[];
      }>;
    };
    processingMode: 'GEMINI_LIVE' | 'SIMULATED_LOCAL';
    fallbackReason?: string;
  };
}

export async function analyzeMediaApi(params: {
  base64Data: string;
  mimeType: string;
  filename: string;
  requirementId: string;
  requirementTitle: string;
  requirementDescription: string;
}) {
  const headers = await buildRequestHeaders();
  const res = await fetch('/api/vision/analyze', {
    method: 'POST',
    headers,
    body: JSON.stringify(params),
  });
  const data = await parseJsonSafe(res);
  if (!res.ok) {
    throw new Error(String(data.error || 'Media analysis unavailable'));
  }
  return data as unknown as {
    result: {
      aiDescription: string;
      blurStatus: 'SHARP' | 'SLIGHT_BLUR' | 'BLURRED' | 'NOT_APPLICABLE';
      visibility: 'CLEAR' | 'PARTIAL' | 'OBSCURED' | 'NOT_APPLICABLE';
      lighting: 'ADEQUATE' | 'DIM' | 'HARSH_GLARE' | 'NOT_APPLICABLE';
      targetObjectVisible: boolean;
      relevantToRequirement: boolean;
      extractedText: string[];
      visualSummary: string;
      limitations: string[];
    };
    processingMode: 'GEMINI_LIVE';
    sha256?: string;
    cacheHit?: boolean;
  };
}

export async function compareCrossModalApi(params: {
  requirementId: string;
  requirementTitle: string;
  workerStatement: string;
  visualDescription: string;
  extractedText: string[];
  allowLocalFallback?: boolean;
}) {
  const headers = await buildRequestHeaders();
  const res = await fetch('/api/challenge/compare', {
    method: 'POST',
    headers,
    body: JSON.stringify(params),
  });
  const data = await parseJsonSafe(res);
  if (!res.ok) {
    throw new Error(String(data.error || 'Cross-modal comparison failed'));
  }
  return data as unknown as {
    result: {
      hasContradiction: boolean;
      severity: 'NONE' | 'MEDIUM' | 'HIGH';
      explanation: string;
      statementA: string;
      statementB: string;
      recommendedAction: string;
    };
    processingMode: 'GEMINI_LIVE' | 'SIMULATED_LOCAL';
  };
}

export async function generateDossierNarrativeApi(params: {
  taskCode: string;
  taskPackVersion: string;
  equipmentTag: string;
  workflowStatus: string;
  evaluationsSummary: string;
  openChallenges: number;
  unresolvedContradictions: number;
}): Promise<{ narrative: string; mode: 'GEMINI_LIVE' | 'DETERMINISTIC_TEMPLATE' }> {
  const headers = await buildRequestHeaders();
  const res = await fetch('/api/dossier/narrative', {
    method: 'POST',
    headers,
    body: JSON.stringify(params),
  });
  const data = await parseJsonSafe(res);
  if (!res.ok) {
    throw new Error(String(data.error || 'Failed to generate dossier summary'));
  }
  return data as unknown as { narrative: string; mode: 'GEMINI_LIVE' | 'DETERMINISTIC_TEMPLATE' };
}

export async function copilotRespondApi(params: {
  message: string;
  taskCode: string;
  currentRequirement: string;
  workflowStatus: string;
}): Promise<{ reply: string; refused: boolean; mode: 'GEMINI_LIVE' | 'GUARDRAIL' | 'DETERMINISTIC_TEMPLATE' }> {
  const headers = await buildRequestHeaders();
  const res = await fetch('/api/assistant/respond', {
    method: 'POST',
    headers,
    body: JSON.stringify(params),
  });
  const data = await parseJsonSafe(res);
  if (!res.ok) {
    throw new Error(String(data.error || 'Copilot request failed'));
  }
  return data as unknown as {
    reply: string;
    refused: boolean;
    mode: 'GEMINI_LIVE' | 'GUARDRAIL' | 'DETERMINISTIC_TEMPLATE';
  };
}

export function fileToBase64(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const comma = result.indexOf(',');
      resolve(comma >= 0 ? result.slice(comma + 1) : result);
    };
    reader.onerror = () => reject(new Error('Could not read file'));
    reader.readAsDataURL(file);
  });
}

export async function assetUrlToBase64(url: string): Promise<{ base64: string; mimeType: string; size: number }> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Could not fetch asset ${url}`);
  const blob = await res.blob();
  const base64 = await fileToBase64(blob);
  return { base64, mimeType: blob.type || 'image/jpeg', size: blob.size };
}
