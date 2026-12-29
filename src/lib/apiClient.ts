export interface HealthStatus {
  ok: boolean;
  geminiConfigured: boolean;
  services: {
    speechTranscription: string;
    visionAnalysis: string;
    verificationEngine: string;
  };
}

export async function fetchHealth(): Promise<HealthStatus> {
  const res = await fetch('/api/health');
  if (!res.ok) throw new Error('Backend health check failed');
  return res.json();
}

export async function transcribeAudioApi(params: {
  base64Audio: string;
  mimeType: string;
  languageHint?: string;
}): Promise<{ transcript: string; processingMode: 'GEMINI_LIVE' }> {
  const res = await fetch('/api/speech/transcribe', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Audio transcription failed');
  }
  return data;
}

export async function interpretSpeechApi(params: {
  transcript: string;
  language: string;
  requirementId: string;
  requirementTitle: string;
  requirementDescription: string;
  allowLocalFallback?: boolean;
}) {
  const res = await fetch('/api/speech/interpret', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Speech interpretation failed');
  }
  return data as {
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
  const res = await fetch('/api/vision/analyze', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Media analysis unavailable');
  }
  return data as {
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
  const res = await fetch('/api/challenge/compare', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Cross-modal comparison failed');
  }
  return data as {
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
  const res = await fetch('/api/dossier/narrative', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  if (!res.ok) {
    throw new Error('Failed to generate dossier summary');
  }
  return res.json();
}

export async function copilotRespondApi(params: {
  message: string;
  taskCode: string;
  currentRequirement: string;
  workflowStatus: string;
}): Promise<{ reply: string; refused: boolean; mode: 'GEMINI_LIVE' | 'GUARDRAIL' | 'DETERMINISTIC_TEMPLATE' }> {
  const res = await fetch('/api/assistant/respond', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  if (!res.ok) {
    throw new Error('Copilot request failed');
  }
  return res.json();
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
