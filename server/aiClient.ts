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

interface EndpointMetric {
  label: string;
  calls: number;
  successes: number;
  failures: number;
  retries: number;
  cacheHits: number;
  totalElapsedMs: number;
  maxElapsedMs: number;
  lastCallAt: string | null;
}

const telemetryStartedAt = new Date().toISOString();
const telemetryMap = new Map<string, EndpointMetric>();

function getOrCreateMetric(label: string): EndpointMetric {
  let m = telemetryMap.get(label);
  if (!m) {
    m = {
      label,
      calls: 0,
      successes: 0,
      failures: 0,
      retries: 0,
      cacheHits: 0,
      totalElapsedMs: 0,
      maxElapsedMs: 0,
      lastCallAt: null,
    };
    telemetryMap.set(label, m);
  }
  return m;
}

export function recordCacheHit(label: string): void {
  const m = getOrCreateMetric(label);
  m.cacheHits += 1;
  m.lastCallAt = new Date().toISOString();
}

export function getAiTelemetrySnapshot() {
  const endpoints = Array.from(telemetryMap.values()).map((m) => ({
    label: m.label,
    calls: m.calls,
    successes: m.successes,
    failures: m.failures,
    retries: m.retries,
    cacheHits: m.cacheHits,
    avgElapsedMs: m.calls > 0 ? Math.round(m.totalElapsedMs / m.calls) : 0,
    maxElapsedMs: m.maxElapsedMs,
    lastCallAt: m.lastCallAt,
  }));
  const totalCalls = endpoints.reduce((s, e) => s + e.calls, 0);
  const totalCacheHits = endpoints.reduce((s, e) => s + e.cacheHits, 0);
  const totalFailures = endpoints.reduce((s, e) => s + e.failures, 0);
  const totalRetries = endpoints.reduce((s, e) => s + e.retries, 0);
  return {
    startedAt: telemetryStartedAt,
    totalCalls,
    totalCacheHits,
    totalFailures,
    totalRetries,
    endpoints,
  };
}

export async function withTimeoutAndRetry<T>(
  operation: () => Promise<T>,
  options: { label: string; timeoutMs?: number; maxRetries?: number }
): Promise<T> {
  const timeoutMs = options.timeoutMs ?? 25_000;
  const maxRetries = options.maxRetries ?? 2;
  let lastError: unknown;
  const metric = getOrCreateMetric(options.label);

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    const startedAt = Date.now();
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const result = await Promise.race([
        operation(),
        new Promise<never>((_, reject) => {
          timer = setTimeout(
            () => reject(new Error(`AI_TIMEOUT: ${options.label} timed out after ${timeoutMs}ms`)),
            timeoutMs
          );
        }),
      ]);
      if (timer) clearTimeout(timer);
      const elapsedMs = Date.now() - startedAt;
      metric.calls += 1;
      metric.successes += 1;
      metric.totalElapsedMs += elapsedMs;
      metric.maxElapsedMs = Math.max(metric.maxElapsedMs, elapsedMs);
      metric.lastCallAt = new Date().toISOString();
      console.info(
        JSON.stringify({
          event: 'ai_call_ok',
          label: options.label,
          attempt: attempt + 1,
          elapsedMs,
        })
      );
      return result;
    } catch (err) {
      if (timer) clearTimeout(timer);
      lastError = err;
      const elapsedMs = Date.now() - startedAt;
      const msg = err instanceof Error ? err.message : String(err);
      const isTransient = /429|RESOURCE_EXHAUSTED|502|503|504|UNAVAILABLE|ECONNRESET|ETIMEDOUT|AI_TIMEOUT/i.test(msg);

      console.warn(
        JSON.stringify({
          event: 'ai_call_err',
          label: options.label,
          attempt: attempt + 1,
          elapsedMs,
          transient: isTransient,
        })
      );

      if (!isTransient || attempt >= maxRetries) {
        metric.calls += 1;
        metric.failures += 1;
        metric.totalElapsedMs += elapsedMs;
        metric.maxElapsedMs = Math.max(metric.maxElapsedMs, elapsedMs);
        metric.lastCallAt = new Date().toISOString();
        throw err;
      }

      metric.retries += 1;
      const backoffMs = Math.min(4000, 400 * Math.pow(2, attempt)) + Math.floor(Math.random() * 200);
      await new Promise((resolve) => setTimeout(resolve, backoffMs));
    }
  }

  throw lastError;
}

export function formatGeminiError(error: unknown): { status: number; message: string; code: string } {
  if (error && typeof error === 'object' && 'status' in error && (error as { status?: unknown }).status === 400) {
    return {
      status: 400,
      code: 'VALIDATION_ERROR',
      message: error instanceof Error ? error.message : 'Invalid request payload.',
    };
  }
  const msg = error instanceof Error ? error.message : String(error);
  if (/AI_TIMEOUT/i.test(msg)) {
    return {
      status: 504,
      code: 'AI_TIMEOUT',
      message: 'AI processing timed out. Please retry or use a smaller file.',
    };
  }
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
