import { GoogleGenAI } from '@google/genai';

export function isGeminiConfigured(): boolean {
  const key = process.env.GEMINI_API_KEY;
  return Boolean(key && key.trim().length > 10 && key !== 'MY_GEMINI_API_KEY');
}

export const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY || '',
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

// Audio transcription and TTS require v1beta
export const audioAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY || '',
  apiVersion: 'v1beta',
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

export function extractJsonFromText(raw: string | undefined): string {
  if (!raw) return '{}';
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  return fenced ? fenced[1].trim() : trimmed;
}

export function formatGeminiError(error: unknown): { status: number; message: string; code: string } {
  const msg = error instanceof Error ? error.message : String(error);
  if (/API_KEY_INVALID|invalid api key|401/i.test(msg)) {
    return {
      status: 401,
      code: 'API_KEY_INVALID',
      message: 'Gemini API key is invalid or not configured. Please check Settings > Secrets.',
    };
  }
  if (/PERMISSION_DENIED|403/i.test(msg)) {
    return {
      status: 403,
      code: 'PERMISSION_DENIED',
      message: 'Gemini API access denied. Verify your key permissions in Settings > Secrets.',
    };
  }
  if (/RESOURCE_EXHAUSTED|429|quota/i.test(msg)) {
    return {
      status: 429,
      code: 'RESOURCE_EXHAUSTED',
      message: 'Gemini API quota exceeded. Please try again later or update your key in Settings > Secrets.',
    };
  }
  return {
    status: 502,
    code: 'AI_SERVICE_ERROR',
    message: msg.slice(0, 240) || 'Upstream AI service error.',
  };
}
