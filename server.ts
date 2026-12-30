import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { z } from 'zod';
import { createServer as createViteServer } from 'vite';
import { formatGeminiError, getAiTelemetrySnapshot, isGeminiConfigured } from './server/aiClient.ts';
import { requireAuthAndRateLimit } from './server/authAndRateLimit.ts';
import {
  interpretSpeechTranscript,
  simulateSpeechInterpretation,
  transcribeAudioBuffer,
} from './server/speechService.ts';
import { analyzeEvidenceMedia } from './server/visionService.ts';
import {
  compareCrossModalEvidence,
  deterministicContradictionFallback,
  generateDossierNarrative,
  handleCopilotQuestion,
} from './server/challengeService.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '20mb' }));

// Return clean JSON errors for malformed JSON or oversized payloads
app.use((err: unknown, _req: express.Request, res: express.Response, next: express.NextFunction) => {
  if (err && typeof err === 'object' && 'type' in err) {
    const typed = err as { type?: string };
    if (typed.type === 'entity.too.large') {
      res.status(413).json({ error: 'Uploaded payload exceeds the 20 MB server limit.', code: 'PAYLOAD_TOO_LARGE' });
      return;
    }
    if (typed.type === 'entity.parse.failed') {
      res.status(400).json({ error: 'Malformed JSON request body.', code: 'INVALID_JSON' });
      return;
    }
  }
  next(err);
});

// Security headers (iframe-safe)
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

// Simple health & capability endpoint (never exposes secrets)
app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    geminiConfigured: isGeminiConfigured(),
    services: {
      speechTranscription: isGeminiConfigured() ? 'GEMINI_READY' : 'SIMULATED_FALLBACK',
      visionAnalysis: isGeminiConfigured() ? 'GEMINI_READY' : 'PROCESSING_UNAVAILABLE_ON_LIVE',
      verificationEngine: 'DETERMINISTIC_ACTIVE',
    },
  });
});

// Server-session AI telemetry endpoint (no prompts, PII, or secrets)
app.get('/api/metrics', requireAuthAndRateLimit, (_req, res) => {
  res.json(getAiTelemetrySnapshot());
});

// 1. Speech transcription endpoint
const TranscribeBodySchema = z.object({
  base64Audio: z.string().min(20).max(16_000_000),
  mimeType: z.string().min(3).max(80),
  languageHint: z.string().max(20).optional(),
});

app.post('/api/speech/transcribe', requireAuthAndRateLimit, async (req, res) => {
  const parsed = TranscribeBodySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid audio payload.' });
    return;
  }
  try {
    const out = await transcribeAudioBuffer(parsed.data);
    res.json(out);
  } catch (err) {
    const formatted = formatGeminiError(err);
    res.status(formatted.status).json({
      error: formatted.message,
      code: formatted.code,
      processingMode: 'PROCESSING_UNAVAILABLE',
    });
  }
});

// 2. Speech transcript interpretation endpoint (supports code-mixed Tamil/Hindi/English)
const InterpretBodySchema = z.object({
  transcript: z.string().min(1).max(4000),
  language: z.string().max(20).default('en-US'),
  requirementId: z.string().max(20).default('R01'),
  requirementTitle: z.string().max(240).default('Checklist Requirement'),
  requirementDescription: z.string().max(1000).default(''),
  allowLocalFallback: z.boolean().optional(),
});

app.post('/api/speech/interpret', requireAuthAndRateLimit, async (req, res) => {
  const parsed = InterpretBodySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid transcript payload.' });
    return;
  }

  try {
    const out = await interpretSpeechTranscript(parsed.data);
    res.json(out);
  } catch (err) {
    if (parsed.data.allowLocalFallback) {
      res.json({
        result: simulateSpeechInterpretation({
          transcript: parsed.data.transcript,
          language: parsed.data.language,
        }),
        processingMode: 'SIMULATED_LOCAL',
        fallbackReason: formatGeminiError(err).message,
      });
      return;
    }
    const formatted = formatGeminiError(err);
    res.status(formatted.status).json({
      error: formatted.message,
      code: formatted.code,
      processingMode: 'PROCESSING_UNAVAILABLE',
    });
  }
});

// 3. Multimodal Vision & PDF Document Analysis
const VisionBodySchema = z.object({
  base64Data: z.string().min(20).max(16_000_000),
  mimeType: z.string().min(3).max(80),
  filename: z.string().min(1).max(200),
  requirementId: z.string().max(20),
  requirementTitle: z.string().max(240),
  requirementDescription: z.string().max(1000).default(''),
});

app.post('/api/vision/analyze', requireAuthAndRateLimit, async (req, res) => {
  const parsed = VisionBodySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid media upload payload.' });
    return;
  }

  try {
    const out = await analyzeEvidenceMedia(parsed.data);
    res.json(out);
  } catch (err) {
    const formatted = formatGeminiError(err);
    res.status(formatted.status).json({
      error: formatted.message,
      code: formatted.code,
      processingMode: 'PROCESSING_UNAVAILABLE',
    });
  }
});

// 4. Cross-modal contradiction detection
const CompareBodySchema = z.object({
  requirementId: z.string().max(20),
  requirementTitle: z.string().max(240),
  workerStatement: z.string().min(1).max(4000),
  visualDescription: z.string().min(1).max(4000),
  extractedText: z.array(z.string()).max(100).default([]),
  allowLocalFallback: z.boolean().optional(),
});

app.post('/api/challenge/compare', requireAuthAndRateLimit, async (req, res) => {
  const parsed = CompareBodySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid comparison payload.' });
    return;
  }
  try {
    const out = await compareCrossModalEvidence(parsed.data);
    res.json(out);
  } catch (err) {
    if (parsed.data.allowLocalFallback) {
      res.json({
        result: deterministicContradictionFallback({
          workerStatement: parsed.data.workerStatement,
          visualDescription: parsed.data.visualDescription,
        }),
        processingMode: 'SIMULATED_LOCAL',
        fallbackReason: formatGeminiError(err).message,
      });
      return;
    }
    const formatted = formatGeminiError(err);
    res.status(formatted.status).json({
      error: formatted.message,
      code: formatted.code,
    });
  }
});

// 5. Dossier Executive Narrative
const NarrativeBodySchema = z.object({
  taskCode: z.string().max(40),
  taskPackVersion: z.string().max(20),
  equipmentTag: z.string().max(80),
  workflowStatus: z.string().max(40),
  evaluationsSummary: z.string().max(6000),
  openChallenges: z.number().int().min(0).max(500),
  unresolvedContradictions: z.number().int().min(0).max(500),
});

app.post('/api/dossier/narrative', requireAuthAndRateLimit, async (req, res) => {
  const parsed = NarrativeBodySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid dossier narrative payload.' });
    return;
  }
  try {
    const out = await generateDossierNarrative(parsed.data);
    res.json(out);
  } catch {
    res.json({
      narrative: `Evidence dossier summary for ${parsed.data.equipmentTag} (${parsed.data.taskCode} v${parsed.data.taskPackVersion}). Status: ${parsed.data.workflowStatus}. Open challenges: ${parsed.data.openChallenges}. Unresolved contradictions: ${parsed.data.unresolvedContradictions}.`,
      mode: 'DETERMINISTIC_TEMPLATE',
    });
  }
});

// 6. Guarded Conversational Copilot Responder
const CopilotBodySchema = z.object({
  message: z.string().min(1).max(3000),
  taskCode: z.string().max(40).default('FW-INS-001'),
  currentRequirement: z.string().max(200).default('R01'),
  workflowStatus: z.string().max(60).default('INCOMPLETE'),
});

app.post('/api/assistant/respond', requireAuthAndRateLimit, async (req, res) => {
  const parsed = CopilotBodySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid message payload.' });
    return;
  }
  try {
    const out = await handleCopilotQuestion(parsed.data);
    res.json(out);
  } catch {
    res.json({
      reply: `Recorded your message for ${parsed.data.currentRequirement}. Please upload or confirm supporting evidence to advance the checklist.`,
      refused: false,
      mode: 'DETERMINISTIC_TEMPLATE',
    });
  }
});

// Vite middleware in dev / static dist in production
async function startServer() {
  if (!isProduction) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    const srcAssets = path.resolve(__dirname, 'src/assets');
    if (fs.existsSync(srcAssets)) {
      app.use('/src/assets', express.static(srcAssets));
    }
    app.use(express.static(distPath));
    app.use((_req, res) => {
      res.sendFile(path.resolve(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`FIELDWISE AI server listening on port ${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
