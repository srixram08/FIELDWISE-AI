import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  Box,
  Camera,
  CheckCircle2,
  FileCheck2,
  FileText,
  GitBranch,
  History,
  Loader2,
  Mic,
  Send,
  ShieldAlert,
  Square,
  Upload,
} from 'lucide-react';
import { AppShell } from '../components/AppShell.tsx';
import { InspectionPanel3D, type CameraFocus } from '../components/InspectionPanel3D.tsx';
import { SafeImage } from '../components/SafeImage.tsx';
import { StatusIndicator } from '../components/StatusIndicator.tsx';
import { useApp } from '../context/AppContext.tsx';
import {
  analyzeMediaApi,
  assetUrlToBase64,
  compareCrossModalApi,
  copilotRespondApi,
  fileToBase64,
  interpretSpeechApi,
  transcribeAudioApi,
} from '../lib/apiClient.ts';
import { computeSha256Hex, precheckAndCompressImage } from '../lib/imagePrecheck.ts';
import { enqueueCapture } from '../lib/offlineQueue.ts';
import { DEMO_ASSETS } from '../shared/demoData.ts';
import type { EvidenceItem, SupportedLanguage, VoiceRecord } from '../shared/types.ts';
import {
  DOSSIER_DISCLAIMER,
  OUT_OF_AUTHORITY_RESPONSE,
  detectOutOfAuthorityRequest,
  isConfirmationRequirement,
  makeUniqueId,
} from '../shared/verificationEngine.ts';

export function TaskWorkspacePage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const {
    getTaskById,
    getTaskPackById,
    addVoiceRecord,
    addOrReplaceEvidence,
    addContradiction,
    addMessage,
    setTaskStage,
    confirmTaskSummary,
    generateDossier,
    logAudit,
    health,
    refreshOfflineQueue,
  } = useApp();

  const task = id ? getTaskById(id) : undefined;
  const pack = task ? getTaskPackById(task.taskPackId) : undefined;

  const [language, setLanguage] = useState<SupportedLanguage>(task?.language || 'ta-en');
  const [transcriptInput, setTranscriptInput] = useState('');
  const [isRecording, setIsRecording] = useState(false);
  const [busyVoice, setBusyVoice] = useState(false);
  const [busyMedia, setBusyMedia] = useState(false);
  const [busyDossier, setBusyDossier] = useState(false);
  const [busyChat, setBusyChat] = useState(false);
  const [chatInput, setChatInput] = useState('');
  const [show3D, setShow3D] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: 'info' | 'warn' | 'error'; text: string } | null>(null);
  const [lastAudioUrl, setLastAudioUrl] = useState<string | null>(null);

  useEffect(() => {
    if (task?.language) {
      setLanguage(task.language);
    }
    setTranscriptInput('');
    setFeedback(null);
  }, [task?.id, task?.language]);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);

  if (!task || !pack) {
    return (
      <AppShell title="Inspection Not Found" breadcrumb="FIELDWISE AI / Tasks">
        <div className="bg-white border border-[#E2E5E9] rounded-lg p-8 text-center">
          <p className="text-sm text-[#464E59]">The requested field task could not be found.</p>
          <Link
            to="/tasks"
            className="mt-4 inline-flex px-4 py-2 text-xs font-medium text-white bg-[#14181D] rounded-md"
          >
            Return to Field Tasks
          </Link>
        </div>
      </AppShell>
    );
  }

  const currentReq = pack.requirements[task.currentStageIndex] || pack.requirements[0];
  const currentEval = task.evaluations.find((e) => e.requirementId === currentReq.id);
  const activeReqEvidence = task.evidence.filter((e) => e.requirementId === currentReq.id && e.isActive);
  const historicalReqEvidence = task.evidence.filter((e) => e.requirementId === currentReq.id && !e.isActive);
  const reqVoices = task.voiceRecords.filter((v) => v.requirementId === currentReq.id);
  const reqChallenges = task.challenges.filter((c) => c.requirementId === currentReq.id);
  const reqContradictions = task.contradictions.filter((c) => c.requirementId === currentReq.id);

  const supportedCount = task.evaluations.filter((e) => e.status === 'SUPPORTED').length;
  const openChallengesCount = task.challenges.filter((c) => c.status === 'OPEN').length;

  // Real microphone capture via MediaRecorder -> backend Gemini transcription
  const toggleRecording = async () => {
    if (isRecording) {
      mediaRecorderRef.current?.stop();
      setIsRecording(false);
      return;
    }

    setFeedback(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      chunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        const url = URL.createObjectURL(blob);
        setLastAudioUrl(url);
        setBusyVoice(true);
        try {
          const base64Audio = await fileToBase64(blob);
          const transcribed = await transcribeAudioApi({
            base64Audio,
            mimeType: blob.type || 'audio/webm',
            languageHint: language,
          });
          setTranscriptInput(transcribed.transcript);
          setFeedback({
            kind: 'info',
            text: 'Audio transcribed via Gemini Speech service. Review the verbatim text below before submitting.',
          });
        } catch (err) {
          setFeedback({
            kind: 'warn',
            text: `${err instanceof Error ? err.message : 'Audio transcription unavailable'}. You can replay your clip and type or edit the transcript manually below.`,
          });
        } finally {
          setBusyVoice(false);
        }
      };
      mediaRecorderRef.current = recorder;
      recorder.start();
      setIsRecording(true);
    } catch {
      setFeedback({
        kind: 'warn',
        text: 'Microphone permission unavailable in this browser. Type your spoken observation or use a sample code-mixed transcript below.',
      });
    }
  };

  // Submit & interpret voice transcript
  const handleSubmitObservation = async (rawText?: string) => {
    const text = (rawText ?? transcriptInput).trim();
    if (!text) return;
    setFeedback(null);

    // Check out-of-authority guardrail first!
    if (detectOutOfAuthorityRequest(text)) {
      addMessage(task.id, {
        id: `MSG-${Date.now()}-W`,
        role: 'worker',
        text,
        requirementId: currentReq.id,
        timestamp: new Date().toISOString(),
        kind: 'observation',
      });
      addMessage(task.id, {
        id: `MSG-${Date.now()}-R`,
        role: 'assistant',
        text: OUT_OF_AUTHORITY_RESPONSE,
        requirementId: currentReq.id,
        timestamp: new Date().toISOString(),
        kind: 'refusal',
      });
      logAudit('OUT_OF_AUTHORITY_REFUSED', `Refused certification request on ${currentReq.id}: "${text}"`, task.id);
      setTranscriptInput('');
      return;
    }

    setBusyVoice(true);
    try {
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        const voiceId = makeUniqueId('V');
        await enqueueCapture({
          id: makeUniqueId('Q-VOICE'),
          taskId: task.id,
          requirementId: currentReq.id,
          kind: 'voice',
          createdAt: new Date().toISOString(),
          payload: {
            voiceId,
            language,
            rawTranscript: text,
            requirementTitle: currentReq.title,
            requirementDescription: currentReq.description,
          },
        });
        await refreshOfflineQueue();
        addVoiceRecord(task.id, {
          id: voiceId,
          taskId: task.id,
          requirementId: currentReq.id,
          language,
          rawTranscript: text,
          observations: [
            {
              id: `OBS-${voiceId}-1`,
              description: text,
              source: 'voice',
              status: 'needs_clarification',
              technicalTerms: [],
              uncertainTerms: ['offline_pending_interpretation'],
              requirementId: currentReq.id,
            },
          ],
          uncertainSpeechDetected: true,
          clarificationPrompt: 'Saved offline — queued for live interpretation when connectivity returns.',
          processingMode: 'PROCESSING_UNAVAILABLE',
          timestamp: new Date().toISOString(),
          dataOrigin: 'LIVE',
        });
        setFeedback({
          kind: 'warn',
          text: 'Offline — observation saved locally and queued for processing when reconnected.',
        });
        setTranscriptInput('');
        return;
      }

      const interpreted = await interpretSpeechApi({
        transcript: text,
        language,
        requirementId: currentReq.id,
        requirementTitle: currentReq.title,
        requirementDescription: currentReq.description,
        allowLocalFallback: true,
      });

      const voiceId = makeUniqueId('V');
      const record: VoiceRecord = {
        id: voiceId,
        taskId: task.id,
        requirementId: currentReq.id,
        language,
        detectedLanguage: interpreted.result.detectedLanguage,
        rawTranscript: text,
        audioUrl: lastAudioUrl || undefined,
        observations: interpreted.result.observations.map((o, idx) => ({
          ...o,
          id: `OBS-${voiceId}-${idx + 1}`,
          requirementId: currentReq.id,
        })),
        uncertainSpeechDetected: interpreted.result.uncertainSpeechDetected,
        clarificationPrompt: interpreted.result.clarificationPrompt || undefined,
        processingMode: interpreted.processingMode,
        timestamp: new Date().toISOString(),
        dataOrigin: interpreted.processingMode === 'GEMINI_LIVE' ? 'LIVE' : 'SIMULATED',
      };

      addVoiceRecord(task.id, record);
      addMessage(task.id, {
        id: `MSG-${Date.now()}-W`,
        role: 'worker',
        text,
        requirementId: currentReq.id,
        timestamp: new Date().toISOString(),
        kind: 'observation',
      });
      addMessage(task.id, {
        id: `MSG-${Date.now()}-A`,
        role: 'assistant',
        text: interpreted.result.uncertainSpeechDetected
          ? `Observation ${voiceId} recorded (${interpreted.processingMode}). Uncertain terminology flagged: ${interpreted.result.clarificationPrompt}`
          : `Extracted ${interpreted.result.observations.length} structured observation(s) from ${voiceId} (${interpreted.processingMode}). Please ensure supporting evidence matches this requirement.`,
        requirementId: currentReq.id,
        timestamp: new Date().toISOString(),
        kind: interpreted.result.uncertainSpeechDetected ? 'challenge' : 'analysis',
      });

      // Run cross-modal comparison against any active visual evidence on this requirement
      if (activeReqEvidence.length > 0) {
        await runCrossModalCheck(text, voiceId, activeReqEvidence[0]);
      }

      setTranscriptInput('');
      setLastAudioUrl(null);
      if (interpreted.processingMode === 'SIMULATED_LOCAL') {
        setFeedback({
          kind: 'warn',
          text: 'Gemini live speech interpretation unavailable; labelled SIMULATED_LOCAL deterministic parsing was applied.',
        });
      }
    } catch (err) {
      setFeedback({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Could not process observation.',
      });
    } finally {
      setBusyVoice(false);
    }
  };

  const runCrossModalCheck = async (
    workerStatement: string,
    voiceRecordId: string,
    evidence: EvidenceItem
  ) => {
    try {
      const cmp = await compareCrossModalApi({
        requirementId: currentReq.id,
        requirementTitle: currentReq.title,
        workerStatement,
        visualDescription: evidence.aiDescription,
        extractedText: evidence.qualityAssessment.extractedText,
        allowLocalFallback: true,
      });

      if (cmp.result.hasContradiction) {
        const ctId = `${makeUniqueId('CT')}-${currentReq.id}`;
        addContradiction(task.id, {
          id: ctId,
          taskId: task.id,
          requirementId: currentReq.id,
          voiceRecordId,
          evidenceId: evidence.id,
          statementA: cmp.result.statementA,
          sourceA: `Voice ${voiceRecordId}`,
          statementB: cmp.result.statementB,
          sourceB: `Evidence ${evidence.id}`,
          severity: cmp.result.severity === 'HIGH' ? 'HIGH' : 'MEDIUM',
          explanation: cmp.result.explanation,
          status: 'CONFLICT_UNRESOLVED',
          createdAt: new Date().toISOString(),
        });
        addMessage(task.id, {
          id: `MSG-${Date.now()}-CT`,
          role: 'assistant',
          text: `Cross-Modal Contradiction Detected (${ctId}): ${cmp.result.explanation} ${cmp.result.recommendedAction}`,
          requirementId: currentReq.id,
          timestamp: new Date().toISOString(),
          kind: 'challenge',
        });
      }
    } catch {
      // Do not destroy uploaded evidence if contradiction comparison fails
    }
  };

  // Process uploaded photo or PDF file (with real Gemini Vision/Document analysis)
  const processUploadedFile = async (
    file: File,
    replaceId?: string
  ) => {
    if (file.size > 10 * 1024 * 1024) {
      setFeedback({ kind: 'error', text: 'File exceeds 10 MB limit. Please upload a smaller image or PDF.' });
      return;
    }
    setBusyMedia(true);
    setFeedback(null);
    const evId = makeUniqueId('EV');
    try {
      const isPdf = file.type === 'application/pdf';
      let base64Data: string;
      let dataUrl: string;
      let uploadMime = file.type || 'image/jpeg';
      let uploadSize = file.size;
      let precheckNote = '';
      let contentHash = '';

      if (isPdf) {
        const buf = await file.arrayBuffer();
        contentHash = await computeSha256Hex(buf);
        base64Data = await fileToBase64(file);
        dataUrl = '';
      } else {
        const pre = await precheckAndCompressImage(file);
        base64Data = pre.base64Data;
        dataUrl = pre.dataUrl;
        uploadMime = pre.mimeType;
        uploadSize = pre.compressedSizeBytes;
        contentHash = pre.sha256;
        const parts: string[] = [];
        if (pre.wasCompressed) {
          parts.push(`compressed ${Math.round(pre.originalSizeBytes / 1024)}KB → ${Math.round(pre.compressedSizeBytes / 1024)}KB`);
        }
        parts.push(`pre-check: ${pre.estimatedBlur} (sharpness ${pre.blurScore}), ${pre.estimatedLighting}`);
        if (contentHash) parts.push(`SHA-256 ${contentHash.slice(0, 10)}`);
        precheckNote = parts.join(' · ');
      }

      let item: EvidenceItem;
      const isOffline = typeof navigator !== 'undefined' && !navigator.onLine;
      if (isOffline) {
        const queuedOk = await enqueueCapture({
          id: makeUniqueId('Q-EV'),
          taskId: task.id,
          requirementId: currentReq.id,
          kind: 'evidence',
          createdAt: new Date().toISOString(),
          payload: {
            evidenceId: evId,
            filename: file.name,
            mimeType: uploadMime,
            fileSizeBytes: uploadSize,
            base64Data,
            dataUrl,
            requirementTitle: currentReq.title,
            requirementDescription: currentReq.description,
            replaceId,
            precheckNote: precheckNote || undefined,
            contentSha256: contentHash || undefined,
          },
        });
        if (queuedOk) {
          await refreshOfflineQueue();
        }
        item = {
          id: evId,
          taskId: task.id,
          requirementId: currentReq.id,
          type: isPdf ? 'document' : 'photo',
          filename: file.name,
          mimeType: uploadMime,
          fileSizeBytes: uploadSize,
          previewUrl: dataUrl,
          uploadedAt: new Date().toISOString(),
          processingStatus: 'PROCESSING_UNAVAILABLE',
          aiDescription: 'Saved offline. Queued in IndexedDB for automated analysis once connectivity returns.',
          qualityAssessment: {
            blurStatus: 'NOT_APPLICABLE',
            visibility: 'NOT_APPLICABLE',
            lighting: 'NOT_APPLICABLE',
            targetObjectVisible: false,
            relevantToRequirement: true,
            extractedText: [],
            visualSummary: 'Pending network sync for automated clarity assessment.',
            limitations: [
              'Captured while offline — queued locally in IndexedDB.',
              ...(precheckNote ? [precheckNote] : []),
            ],
          },
          sourceReference: `Queued offline (${queuedOk ? 'IndexedDB' : 'session-only'})${contentHash ? ` · SHA-256 ${contentHash.slice(0, 10)}` : ''}`,
          isActive: true,
          dataOrigin: 'LIVE',
          contentSha256: contentHash || undefined,
        };
        setFeedback({
          kind: 'warn',
          text: queuedOk
            ? 'Offline — file preserved locally and queued for automated vision analysis when reconnected.'
            : 'Offline — IndexedDB unavailable, preserved in active session only.',
        });
      } else {
        try {
          const analyzed = await analyzeMediaApi({
            base64Data,
            mimeType: uploadMime,
            filename: file.name,
            requirementId: currentReq.id,
            requirementTitle: currentReq.title,
            requirementDescription: currentReq.description,
          });
          const cacheTag = analyzed.cacheHit ? ' · cached duplicate' : '';
          item = {
            id: evId,
            taskId: task.id,
            requirementId: currentReq.id,
            type: isPdf ? 'document' : 'photo',
            filename: file.name,
            mimeType: uploadMime,
            fileSizeBytes: uploadSize,
            previewUrl: dataUrl,
            uploadedAt: new Date().toISOString(),
            processingStatus: 'PROCESSED',
            aiDescription: analyzed.result.aiDescription,
            qualityAssessment: {
              blurStatus: analyzed.result.blurStatus,
              visibility: analyzed.result.visibility,
              lighting: analyzed.result.lighting,
              targetObjectVisible: analyzed.result.targetObjectVisible,
              relevantToRequirement: analyzed.result.relevantToRequirement,
              extractedText: analyzed.result.extractedText,
              visualSummary: analyzed.result.visualSummary,
              limitations: analyzed.result.limitations,
            },
            sourceReference: `${replaceId ? `Replacement for ${replaceId}` : 'Live Upload'} (Gemini Live Vision${cacheTag})${precheckNote ? ` · ${precheckNote}` : ''}`,
            isActive: true,
            dataOrigin: 'LIVE',
            contentSha256: analyzed.sha256 || contentHash || undefined,
          };
          if (precheckNote) {
            setFeedback({
              kind: 'info',
              text: `Image processed (${precheckNote}${analyzed.cacheHit ? ' · reused cached vision analysis' : ''}).`,
            });
          }
        } catch (apiErr) {
          // Reliability requirement: preserve evidence with PROCESSING_UNAVAILABLE rather than fabricating an assessment!
          item = {
            id: evId,
            taskId: task.id,
            requirementId: currentReq.id,
            type: isPdf ? 'document' : 'photo',
            filename: file.name,
            mimeType: uploadMime,
            fileSizeBytes: uploadSize,
            previewUrl: dataUrl,
            uploadedAt: new Date().toISOString(),
            processingStatus: 'PROCESSING_UNAVAILABLE',
            aiDescription: 'Evidence preserved safely. Automated image analysis was unavailable.',
            qualityAssessment: {
              blurStatus: 'NOT_APPLICABLE',
              visibility: 'NOT_APPLICABLE',
              lighting: 'NOT_APPLICABLE',
              targetObjectVisible: false,
              relevantToRequirement: true,
              extractedText: [],
              visualSummary: 'Automated assessment unavailable — retry or route to manual review.',
              limitations: [
                apiErr instanceof Error ? apiErr.message : 'Vision API unavailable.',
                ...(precheckNote ? [precheckNote] : []),
              ],
            },
            sourceReference: `Preserved upload — PROCESSING_UNAVAILABLE${contentHash ? ` · SHA-256 ${contentHash.slice(0, 10)}` : ''}`,
            isActive: true,
            dataOrigin: 'LIVE',
            contentSha256: contentHash || undefined,
          };
          setFeedback({
            kind: 'warn',
            text: 'Your evidence was preserved safely, but automated vision processing is currently unavailable (marked PROCESSING_UNAVAILABLE).',
          });
        }
      }

      addOrReplaceEvidence(task.id, item, replaceId);

      const challengeRaised =
        item.qualityAssessment.blurStatus === 'BLURRED' ||
        item.qualityAssessment.visibility === 'OBSCURED' ||
        !item.qualityAssessment.relevantToRequirement ||
        item.processingStatus === 'PROCESSING_UNAVAILABLE';

      addMessage(task.id, {
        id: makeUniqueId('MSG'),
        role: 'assistant',
        text: challengeRaised
          ? `Evidence ${item.id} (${item.filename}) requires attention: ${item.aiDescription} Previous evidence remains in immutable history.`
          : `Evidence ${item.id} (${item.filename}) passed visual clarity check (${item.qualityAssessment.blurStatus}, ${item.qualityAssessment.lighting}). Extracted text: ${item.qualityAssessment.extractedText.join(', ') || 'none'}.`,
        requirementId: currentReq.id,
        timestamp: new Date().toISOString(),
        kind: challengeRaised ? 'challenge' : 'analysis',
      });

      if (reqVoices.length > 0 && item.processingStatus === 'PROCESSED') {
        await runCrossModalCheck(reqVoices[reqVoices.length - 1].rawTranscript, reqVoices[reqVoices.length - 1].id, item);
      }
    } finally {
      setBusyMedia(false);
    }
  };

  // Sample demo image injector (explicitly labelled SIMULATED — calls real Gemini if available, or honest simulated fallback!)
  const handleAttachSampleAsset = async (
    kind: 'blurred_label' | 'clear_label' | 'indicator_conflict' | 'enclosure'
  ) => {
    setBusyMedia(true);
    setFeedback(null);
    const meta = {
      blurred_label: {
        url: DEMO_ASSETS.labelBlurred,
        filename: 'sample_label_blurred.jpg',
        fallbackDesc: 'Simulated blurred nameplate photo with severe horizontal motion blur and overhead glare.',
        blur: 'BLURRED' as const,
        vis: 'OBSCURED' as const,
        light: 'HARSH_GLARE' as const,
        extracted: [] as string[],
      },
      clear_label: {
        url: DEMO_ASSETS.labelClear,
        filename: 'sample_label_clear.jpg',
        fallbackDesc: 'Sharp close-up of riveted brushed stainless steel nameplate reading MODEL FW-402A, SERIAL IND-88412, RATED 400V AC, MFG 2025.',
        blur: 'SHARP' as const,
        vis: 'CLEAR' as const,
        light: 'ADEQUATE' as const,
        extracted: ['MODEL FW-402A', 'SERIAL IND-88412', 'RATED 400V AC', 'MFG 2025'],
      },
      indicator_conflict: {
        url: DEMO_ASSETS.indicatorAmber,
        filename: 'sample_indicator_panel.jpg',
        fallbackDesc: 'Indicator array where POWER ON appears unlit/dark while SYSTEM RUNNING lamp is softly lit green.',
        blur: 'SHARP' as const,
        vis: 'CLEAR' as const,
        light: 'ADEQUATE' as const,
        extracted: ['FAULT', 'POWER ON', 'SYSTEM RUNNING'],
      },
      enclosure: {
        url: DEMO_ASSETS.enclosureExterior,
        filename: 'sample_enclosure_exterior.jpg',
        fallbackDesc: 'Exterior grey electrical enclosure with intact latches, sealed cable glands, and unobstructed clearance zone.',
        blur: 'SHARP' as const,
        vis: 'CLEAR' as const,
        light: 'ADEQUATE' as const,
        extracted: ['CONTROL PANEL CP-104'],
      },
    }[kind];

    const evId = makeUniqueId('EV');
    const prevActive = activeReqEvidence[0]?.id;

    try {
      let item: EvidenceItem;
      if (health?.geminiConfigured) {
        try {
          const { base64, mimeType, size } = await assetUrlToBase64(meta.url);
          const analyzed = await analyzeMediaApi({
            base64Data: base64,
            mimeType,
            filename: meta.filename,
            requirementId: currentReq.id,
            requirementTitle: currentReq.title,
            requirementDescription: currentReq.description,
          });
          item = {
            id: evId,
            taskId: task.id,
            requirementId: currentReq.id,
            type: 'photo',
            filename: meta.filename,
            mimeType,
            fileSizeBytes: size,
            previewUrl: meta.url,
            uploadedAt: new Date().toISOString(),
            processingStatus: 'PROCESSED',
            aiDescription: analyzed.result.aiDescription,
            qualityAssessment: {
              blurStatus: analyzed.result.blurStatus,
              visibility: analyzed.result.visibility,
              lighting: analyzed.result.lighting,
              targetObjectVisible: analyzed.result.targetObjectVisible,
              relevantToRequirement: analyzed.result.relevantToRequirement,
              extractedText: analyzed.result.extractedText,
              visualSummary: analyzed.result.visualSummary,
              limitations: analyzed.result.limitations,
            },
            sourceReference: prevActive ? `Sample replacement for ${prevActive} (Gemini Vision)` : 'Demo sample analyzed by Gemini Vision',
            isActive: true,
            dataOrigin: 'SIMULATED',
          };
        } catch {
          item = {
            id: evId,
            taskId: task.id,
            requirementId: currentReq.id,
            type: 'photo',
            filename: meta.filename,
            mimeType: 'image/jpeg',
            fileSizeBytes: 910000,
            previewUrl: meta.url,
            uploadedAt: new Date().toISOString(),
            processingStatus: 'SIMULATED_LOCAL',
            aiDescription: meta.fallbackDesc,
            qualityAssessment: {
              blurStatus: meta.blur,
              visibility: meta.vis,
              lighting: meta.light,
              targetObjectVisible: true,
              relevantToRequirement: true,
              extractedText: meta.extracted,
              visualSummary: meta.fallbackDesc,
              limitations: ['Labelled SIMULATED_LOCAL demonstration assessment (Gemini call unavailable).'],
            },
            sourceReference: prevActive ? `SIMULATED replacement for ${prevActive}` : 'SIMULATED demo sample',
            isActive: true,
            dataOrigin: 'SIMULATED',
          };
        }
      } else {
        item = {
          id: evId,
          taskId: task.id,
          requirementId: currentReq.id,
          type: 'photo',
          filename: meta.filename,
          mimeType: 'image/jpeg',
          fileSizeBytes: 910000,
          previewUrl: meta.url,
          uploadedAt: new Date().toISOString(),
          processingStatus: 'SIMULATED_LOCAL',
          aiDescription: meta.fallbackDesc,
          qualityAssessment: {
            blurStatus: meta.blur,
            visibility: meta.vis,
            lighting: meta.light,
            targetObjectVisible: true,
            relevantToRequirement: true,
            extractedText: meta.extracted,
            visualSummary: meta.fallbackDesc,
            limitations: ['Labelled SIMULATED_LOCAL demonstration assessment.'],
          },
          sourceReference: prevActive ? `SIMULATED replacement for ${prevActive}` : 'SIMULATED demo sample',
          isActive: true,
          dataOrigin: 'SIMULATED',
        };
      }

      addOrReplaceEvidence(task.id, item, prevActive);
      addMessage(task.id, {
        id: `MSG-${Date.now()}-SM`,
        role: 'assistant',
        text:
          item.qualityAssessment.blurStatus === 'BLURRED'
            ? `Active Evidence Challenge raised: ${item.id} (${item.filename}) is blurred or obscured. Please capture or attach a sharp retake. ${prevActive ? `${prevActive} retained in history.` : ''}`
            : `Attached ${item.id} (${item.filename}) [${item.processingStatus}]. Clarity: ${item.qualityAssessment.blurStatus}, Visibility: ${item.qualityAssessment.visibility}.`,
        requirementId: currentReq.id,
        timestamp: new Date().toISOString(),
        kind: item.qualityAssessment.blurStatus === 'BLURRED' ? 'challenge' : 'analysis',
      });

      if (reqVoices.length > 0) {
        await runCrossModalCheck(reqVoices[reqVoices.length - 1].rawTranscript, reqVoices[reqVoices.length - 1].id, item);
      }
    } finally {
      setBusyMedia(false);
    }
  };

  const handleChatSend = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = chatInput.trim();
    if (!text || busyChat) return;
    setChatInput('');
    setBusyChat(true);
    addMessage(task.id, {
      id: makeUniqueId('MSG'),
      role: 'worker',
      text,
      requirementId: currentReq.id,
      timestamp: new Date().toISOString(),
    });
    try {
      const res = await copilotRespondApi({
        message: text,
        taskCode: task.taskCode,
        currentRequirement: `${currentReq.id}: ${currentReq.title}`,
        workflowStatus: task.workflowStatus,
      });
      addMessage(task.id, {
        id: makeUniqueId('MSG'),
        role: 'assistant',
        text: res.reply,
        requirementId: currentReq.id,
        timestamp: new Date().toISOString(),
        kind: res.refused ? 'refusal' : 'prompt',
      });
      if (res.refused) {
        logAudit('OUT_OF_AUTHORITY_REFUSED', `Intercepted request: "${text}"`, task.id);
      }
    } catch (err) {
      addMessage(task.id, {
        id: makeUniqueId('MSG'),
        role: 'assistant',
        text: err instanceof Error ? err.message : 'Unable to reach copilot service right now. Please retry.',
        requirementId: currentReq.id,
        timestamp: new Date().toISOString(),
        kind: 'challenge',
      });
    } finally {
      setBusyChat(false);
    }
  };

  const handleGenerateDossier = async () => {
    setBusyDossier(true);
    try {
      const d = await generateDossier(task.id);
      navigate(`/dossiers/${d.id}`);
    } finally {
      setBusyDossier(false);
    }
  };

  return (
    <AppShell
      title={`${task.equipmentTag} — Guided Inspection`}
      breadcrumb={`${task.taskCode} v${task.taskPackVersion} / ${task.id} · ${task.dataOrigin}`}
      actions={
        <>
          <Link
            to={`/evidence-graph/${task.id}`}
            className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#2F353D] bg-white border border-[#CFD4DC] rounded-md hover:bg-[#EEF0F2] whitespace-nowrap shrink-0"
          >
            <GitBranch className="w-3.5 h-3.5" />
            <span>Dependency Graph</span>
          </Link>
          <button
            type="button"
            onClick={handleGenerateDossier}
            disabled={busyDossier}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[#14181D] rounded-md hover:bg-[#2F353D] disabled:opacity-60 whitespace-nowrap shrink-0"
          >
            {busyDossier ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FileCheck2 className="w-3.5 h-3.5" />}
            <span>Generate Dossier</span>
          </button>
        </>
      }
    >
      {/* Progress & Deterministic Status Banner */}
      <div className="mb-5 bg-white border border-[#E2E5E9] rounded-lg p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#636C78]">
            <span>Deterministic Workflow Status:</span>
            <StatusIndicator status={task.workflowStatus} />
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">
              {supportedCount} / {pack.requirements.length} supported
            </span>
            <span aria-hidden="true">·</span>
            <span className={`font-mono tabular-nums ${openChallengesCount > 0 ? 'text-[#D94E07] font-medium' : ''}`}>
              {openChallengesCount} open challenge{openChallengesCount === 1 ? '' : 's'}
            </span>
          </div>
          <div className="mt-2 h-1.5 w-full md:w-96 bg-[#EEF0F2] rounded-full overflow-hidden">
            <div
              className="h-full bg-[#EA580C] transition-all duration-300"
              style={{ width: `${Math.round((supportedCount / pack.requirements.length) * 100)}%` }}
            />
          </div>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => setShow3D((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-md border transition-colors whitespace-nowrap ${
              show3D
                ? 'bg-[#14181D] text-white border-[#14181D]'
                : 'bg-white text-[#14181D] border-[#CFD4DC] hover:bg-[#EEF0F2]'
            }`}
          >
            <Box className="w-3.5 h-3.5 text-[#EA580C]" />
            <span>{show3D ? 'Hide 3D Twin' : '3D Equipment View'}</span>
          </button>
          <label htmlFor="ws-lang" className="text-xs font-bold text-[#464E59]">Language:</label>
          <select
            id="ws-lang"
            value={language}
            onChange={(e) => setLanguage(e.target.value as SupportedLanguage)}
            className="px-2.5 py-1.5 text-xs font-medium bg-white border border-[#CFD4DC] rounded-md"
          >
            <option value="en-US">English</option>
            <option value="ta-IN">Tamil</option>
            <option value="hi-IN">Hindi</option>
            <option value="ta-en">Tamil-English</option>
            <option value="hi-en">Hindi-English</option>
          </select>
        </div>
      </div>

      {show3D && (
        <div className="mb-5 fw-enter">
          <InspectionPanel3D
            title={`${task.equipmentTag} · Focused on ${currentReq.id}`}
            heightClass="h-[340px]"
            focusRequirement={(['R01', 'R02', 'R03'].includes(currentReq.id) ? currentReq.id : 'overview') as CameraFocus}
          />
        </div>
      )}

      {feedback && (
        <div
          className={`mb-5 px-4 py-3 rounded-md border text-xs ${
            feedback.kind === 'error'
              ? 'bg-red-50 border-red-200 text-red-800'
              : feedback.kind === 'warn'
                ? 'bg-[#FFF7ED] border-[#FED7AA] text-[#9A3412]'
                : 'bg-emerald-50 border-emerald-200 text-emerald-800'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* 3-Column Guided Workspace */}
      <div className="grid lg:grid-cols-12 gap-6 items-start">
        {/* Column 1: Checklist Stage Stepper */}
        <section className="lg:col-span-3 bg-white border border-[#E2E5E9] rounded-lg overflow-hidden">
          <div className="px-4 py-3 border-b border-[#E2E5E9] bg-[#FAFAFB] text-xs font-semibold text-[#14181D]">
            Checklist Stages ({pack.code})
          </div>
          <div className="divide-y divide-[#EEF0F2]">
            {pack.requirements.map((req, idx) => {
              const ev = task.evaluations.find((e) => e.requirementId === req.id);
              const active = idx === task.currentStageIndex;
              return (
                <button
                  key={req.id}
                  type="button"
                  onClick={() => setTaskStage(task.id, idx)}
                  className={`w-full text-left px-4 py-3.5 transition-colors ${
                    active ? 'bg-[#FFF7ED]' : 'hover:bg-[#FAFAFB]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className={`text-xs font-mono font-semibold ${active ? 'text-[#EA580C]' : 'text-[#14181D]'}`}>
                      {req.id}
                    </span>
                    <StatusIndicator status={ev?.status || 'NOT_STARTED'} compact />
                  </div>
                  <div className="mt-1 text-xs font-medium text-[#2F353D] leading-snug">{req.title}</div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Column 2: Active Stage Voice + Multimodal Capture */}
        <section className="lg:col-span-5 space-y-5">
          {/* Active Step Card */}
          <div className="bg-white border border-[#E2E5E9] rounded-lg p-5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-mono font-semibold text-[#EA580C]">
                Stage {task.currentStageIndex + 1} of {pack.requirements.length} · {currentReq.id}
              </span>
              <StatusIndicator status={currentEval?.status || 'NOT_STARTED'} compact />
            </div>
            <h2 className="mt-1.5 text-lg font-semibold text-[#14181D]">{currentReq.title}</h2>
            <p className="mt-2 text-sm text-[#464E59] leading-relaxed">{currentReq.promptQuestion}</p>

            {/* Confirmation Gate driven by TaskPack validationRules */}
            {isConfirmationRequirement(currentReq.id, pack) ? (
              <div className="mt-5 pt-4 border-t border-[#E2E5E9]">
                <p className="text-xs text-[#464E59] leading-relaxed mb-4">
                  {DOSSIER_DISCLAIMER}
                </p>
                {task.workerConfirmed ? (
                  <div className="flex items-center gap-2 text-xs font-medium text-emerald-700">
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Worker confirmation recorded for mandatory summary.</span>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => confirmTaskSummary(task.id)}
                    className="w-full py-2.5 px-4 text-sm font-medium text-white bg-[#14181D] rounded-md hover:bg-[#2F353D]"
                  >
                    Confirm Observations & Prepare Dossier
                  </button>
                )}
              </div>
            ) : (
              <>
                {/* Voice Intelligence Block */}
                <div className="mt-5 pt-4 border-t border-[#E2E5E9]">
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <h3 className="text-xs font-semibold text-[#14181D]">Spoken Observation</h3>
                    <span className="text-[11px] font-mono text-[#636C78]">
                      {currentReq.requiresVoiceObservation ? 'Required' : 'Optional'}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 mb-3">
                    <button
                      type="button"
                      onClick={toggleRecording}
                      disabled={busyVoice}
                      className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-md transition-colors ${
                        isRecording
                          ? 'bg-red-600 text-white hover:bg-red-700'
                          : 'bg-[#14181D] text-white hover:bg-[#2F353D]'
                      }`}
                    >
                      {isRecording ? <Square className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
                      <span>{isRecording ? 'Stop Recording' : 'Record Voice'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        setTranscriptInput('Panel temperature normal ah irukku, but indicator konjam flicker aaguthu.')
                      }
                      className="px-2.5 py-2 text-[11px] font-medium text-[#464E59] bg-[#EEF0F2] rounded-md hover:bg-[#E2E5E9]"
                    >
                      Load Tamil-English Sample
                    </button>
                  </div>

                  {lastAudioUrl && (
                    <audio controls src={lastAudioUrl} className="w-full mb-3 h-9" />
                  )}

                  <textarea
                    rows={3}
                    value={transcriptInput}
                    onChange={(e) => setTranscriptInput(e.target.value)}
                    placeholder="Speak with microphone or enter worker observation (English, Tamil, Hindi, Tanglish, Hinglish)…"
                    className="w-full px-3 py-2 text-sm border border-[#CFD4DC] rounded-md focus:outline-none focus:ring-1 focus:ring-[#EA580C]"
                  />

                  <div className="mt-2 flex justify-end">
                    <button
                      type="button"
                      onClick={() => void handleSubmitObservation()}
                      disabled={busyVoice || !transcriptInput.trim()}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#EA580C] rounded-md hover:bg-[#D94E07] disabled:opacity-50"
                    >
                      {busyVoice && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                      <span>Extract & Check Observation</span>
                    </button>
                  </div>
                </div>

                {/* Multimodal Photo / Document Capture Block */}
                <div className="mt-5 pt-4 border-t border-[#E2E5E9]">
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <h3 className="text-xs font-semibold text-[#14181D]">Supporting Photo or PDF Document</h3>
                    <span className="text-[11px] font-mono text-[#636C78]">
                      Required: {currentReq.requiredEvidenceTypes.join(', ')}
                    </span>
                  </div>

                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*,application/pdf"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) void processUploadedFile(f, activeReqEvidence[0]?.id);
                      e.target.value = '';
                    }}
                  />
                  <input
                    ref={cameraInputRef}
                    type="file"
                    accept="image/*"
                    capture="environment"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) void processUploadedFile(f, activeReqEvidence[0]?.id);
                      e.target.value = '';
                    }}
                  />

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={busyMedia}
                      onClick={() => cameraInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-white bg-[#14181D] rounded-md hover:bg-[#2F353D] disabled:opacity-50"
                    >
                      <Camera className="w-3.5 h-3.5" />
                      <span>Capture Camera</span>
                    </button>
                    <button
                      type="button"
                      disabled={busyMedia}
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#14181D] bg-white border border-[#CFD4DC] rounded-md hover:bg-[#EEF0F2] disabled:opacity-50"
                    >
                      {busyMedia ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
                      <span>{activeReqEvidence.length > 0 ? 'Upload Replacement' : 'Upload Photo / PDF'}</span>
                    </button>
                  </div>

                  {/* Quick Test Demo Evidence Triggers */}
                  <div className="mt-3 pt-3 border-t border-dashed border-[#E2E5E9]">
                    <div className="text-[11px] text-[#636C78] mb-1.5">
                      Quick test sample evidence (<span className="font-mono">SIMULATED</span>):
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        disabled={busyMedia}
                        onClick={() => void handleAttachSampleAsset('blurred_label')}
                        className="px-2.5 py-1 text-[11px] bg-[#FFF7ED] text-[#9A3412] border border-[#FED7AA] rounded hover:bg-[#FFEDD5]"
                      >
                        Blurred Label
                      </button>
                      <button
                        type="button"
                        disabled={busyMedia}
                        onClick={() => void handleAttachSampleAsset('clear_label')}
                        className="px-2.5 py-1 text-[11px] bg-emerald-50 text-emerald-800 border border-emerald-200 rounded hover:bg-emerald-100"
                      >
                        Sharp Label Retake
                      </button>
                      <button
                        type="button"
                        disabled={busyMedia}
                        onClick={() => void handleAttachSampleAsset('indicator_conflict')}
                        className="px-2.5 py-1 text-[11px] bg-red-50 text-red-800 border border-red-200 rounded hover:bg-red-100"
                      >
                        Indicator Conflict Photo
                      </button>
                      <button
                        type="button"
                        disabled={busyMedia}
                        onClick={() => void handleAttachSampleAsset('enclosure')}
                        className="px-2.5 py-1 text-[11px] bg-[#EEF0F2] text-[#2F353D] border border-[#CFD4DC] rounded hover:bg-[#E2E5E9]"
                      >
                        Enclosure Exterior
                      </button>
                    </div>
                  </div>
                </div>
              </>
            )}
          </div>

          {/* Active & Historical Evidence Cards */}
          {(activeReqEvidence.length > 0 || historicalReqEvidence.length > 0) && (
            <div className="bg-white border border-[#E2E5E9] rounded-lg p-5 space-y-4">
              <h3 className="text-xs font-semibold text-[#14181D]">Submitted Evidence for {currentReq.id}</h3>
              {activeReqEvidence.map((ev) => (
                <div key={ev.id} className="border border-[#E2E5E9] rounded-md overflow-hidden">
                  {ev.type === 'document' ? (
                    <div className="p-4 bg-[#FAFAFB] flex items-center gap-3 border-b border-[#E2E5E9]">
                      <FileText className="w-6 h-6 text-[#464E59]" />
                      <div className="text-xs">
                        <div className="font-medium text-[#14181D]">{ev.filename}</div>
                        <div className="font-mono text-[#636C78]">PDF Document · {ev.processingStatus}</div>
                      </div>
                    </div>
                  ) : (
                    <SafeImage
                      src={ev.previewUrl}
                      alt={ev.filename}
                      className="w-full h-44 object-cover border-b border-[#E2E5E9]"
                    />
                  )}
                  <div className="p-3.5 text-xs space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono font-semibold text-[#14181D]">{ev.id} · ACTIVE</span>
                      <span className="font-mono text-[#636C78]">{ev.processingStatus}</span>
                    </div>
                    <p className="text-[#464E59]">{ev.aiDescription}</p>
                    <div className="text-[11px] font-mono text-[#636C78]">
                      Blur: {ev.qualityAssessment.blurStatus} · Visibility: {ev.qualityAssessment.visibility} · Light:{' '}
                      {ev.qualityAssessment.lighting}
                    </div>
                    {ev.qualityAssessment.extractedText.length > 0 && (
                      <div className="text-[11px] font-mono text-[#2F353D]">
                        Text: {ev.qualityAssessment.extractedText.join(' | ')}
                      </div>
                    )}
                  </div>
                </div>
              ))}

              {historicalReqEvidence.length > 0 && (
                <div className="pt-3 border-t border-[#E2E5E9] space-y-2">
                  <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#636C78]">
                    <History className="w-3.5 h-3.5" />
                    <span>Immutable Evidence History ({historicalReqEvidence.length} superseded)</span>
                  </div>
                  {historicalReqEvidence.map((ev) => (
                    <div key={ev.id} className="flex items-center gap-3 p-2.5 bg-[#FAFAFB] border border-[#EEF0F2] rounded">
                      {ev.type === 'document' ? (
                        <div className="w-12 h-10 bg-[#EEF0F2] rounded flex items-center justify-center shrink-0">
                          <FileText className="w-4 h-4 text-[#464E59]" />
                        </div>
                      ) : (
                        <SafeImage src={ev.previewUrl} alt={ev.filename} className="w-12 h-10 object-cover rounded shrink-0" />
                      )}
                      <div className="min-w-0 text-[11px]">
                        <div className="font-mono text-[#464E59] truncate">
                          {ev.id} · Superseded by {ev.supersededById}
                        </div>
                        <div className="text-[#636C78] truncate">{ev.filename}</div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Active Challenges & Contradictions */}
          {(reqChallenges.length > 0 || reqContradictions.length > 0) && (
            <div className="bg-white border border-[#FED7AA] rounded-lg p-5 space-y-3">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#9A3412]">
                <AlertTriangle className="w-4 h-4 text-[#EA580C]" />
                <span>Active Evidence Challenges & Conflicts ({currentReq.id})</span>
              </div>
              {reqChallenges.map((ch) => (
                <div key={ch.id} className="p-3 bg-[#FFF7ED] border border-[#FED7AA] rounded text-xs space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-semibold text-[#9A3412]">{ch.id} · {ch.category.replace(/_/g, ' ')}</span>
                    <StatusIndicator status={ch.status} compact />
                  </div>
                  <p className="text-[#464E59]">{ch.reason}</p>
                  <p className="font-medium text-[#14181D]">Required action: {ch.requestedAction}</p>
                </div>
              ))}
              {reqContradictions.map((ct) => (
                <div key={ct.id} className="p-3 bg-red-50 border border-red-200 rounded text-xs space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-semibold text-red-800">{ct.id} · CROSS-MODAL CONFLICT</span>
                    <StatusIndicator status={ct.status} compact />
                  </div>
                  <p className="text-red-900"><strong>Source A:</strong> {ct.statementA}</p>
                  <p className="text-red-900"><strong>Source B:</strong> {ct.statementB}</p>
                  <p className="text-[#464E59]">{ct.explanation}</p>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Column 3: Copilot Dialogue & Uncertainty Ledger */}
        <section className="lg:col-span-4 space-y-5">
          {/* Uncertainty Ledger */}
          <div className="bg-white border border-[#E2E5E9] rounded-lg p-5">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-xs font-semibold text-[#14181D]">Uncertainty Ledger ({currentReq.id})</h3>
              <span className="text-[11px] font-mono text-[#636C78]">
                Uncertainty: {currentEval?.uncertaintyLevel || 'INDETERMINATE'}
              </span>
            </div>
            <dl className="space-y-3 text-xs">
              <div>
                <dt className="text-[#636C78] font-medium">1. Worker Reported</dt>
                <dd className="mt-0.5 text-[#14181D]">{currentEval?.workerReportedSummary}</dd>
              </div>
              <div className="pt-2 border-t border-[#EEF0F2]">
                <dt className="text-[#636C78] font-medium">2. System Extracted</dt>
                <dd className="mt-0.5 text-[#14181D]">{currentEval?.systemExtractedSummary}</dd>
              </div>
              <div className="pt-2 border-t border-[#EEF0F2]">
                <dt className="text-[#636C78] font-medium">3. Evidence Supports</dt>
                <dd className="mt-0.5 text-[#14181D]">{currentEval?.evidenceSupportedSummary}</dd>
              </div>
              <div className="pt-2 border-t border-[#EEF0F2]">
                <dt className="text-[#636C78] font-medium">4. What Remains Unknown</dt>
                <dd className="mt-0.5 text-[#9A3412]">
                  {currentEval?.unknowns.length
                    ? currentEval.unknowns.join(' · ')
                    : 'No open evidence unknowns identified for this demonstration checklist item.'}
                </dd>
              </div>
            </dl>
          </div>

          {/* Conversational Guidance Thread */}
          <div className="bg-white border border-[#E2E5E9] rounded-lg flex flex-col max-h-[460px]">
            <div className="px-4 py-3 border-b border-[#E2E5E9] bg-[#FAFAFB] text-xs font-semibold text-[#14181D] flex items-center justify-between">
              <span>Copilot Verification Thread</span>
              <span className="font-mono text-[11px] font-normal text-[#636C78]">
                {health?.geminiConfigured ? 'Gemini Connected' : 'Local Fallback Active'}
              </span>
            </div>
            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              {task.messages.length === 0 ? (
                <p className="text-xs text-[#636C78]">Start recording observations or ask a checklist question below.</p>
              ) : (
                task.messages.map((m) => (
                  <div
                    key={m.id}
                    className={`p-3 rounded-md text-xs leading-relaxed border ${
                      m.kind === 'refusal'
                        ? 'bg-red-50 border-red-200 text-red-900'
                        : m.kind === 'challenge'
                          ? 'bg-[#FFF7ED] border-[#FED7AA] text-[#9A3412]'
                          : m.role === 'worker'
                            ? 'bg-[#14181D] border-[#14181D] text-white ml-6'
                            : 'bg-[#F6F7F8] border-[#E2E5E9] text-[#2F353D] mr-4'
                    }`}
                  >
                    <div className="flex items-center justify-between text-[10px] font-mono opacity-75 mb-1">
                      <span className="flex items-center gap-1">
                        {m.kind === 'refusal' && <ShieldAlert className="w-3 h-3" />}
                        {m.role === 'worker' ? 'WORKER' : m.kind === 'refusal' ? 'AUTHORITY GUARDRAIL' : 'FIELDWISE COPILOT'}
                      </span>
                      <span>{m.requirementId || ''}</span>
                    </div>
                    <div>{m.text}</div>
                  </div>
                ))
              )}
            </div>
            <form onSubmit={handleChatSend} className="p-3 border-t border-[#E2E5E9] flex items-center gap-2">
              <input
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                disabled={busyChat}
                placeholder="Ask a checklist question…"
                className="flex-1 px-3 py-2 text-xs border border-[#CFD4DC] rounded-md focus:outline-none focus:ring-1 focus:ring-[#EA580C] disabled:bg-[#F6F7F8]"
              />
              <button
                type="submit"
                disabled={busyChat || !chatInput.trim()}
                className="p-2 text-white bg-[#14181D] rounded-md hover:bg-[#2F353D] disabled:opacity-50"
                aria-label="Send message"
              >
                {busyChat ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
              </button>
            </form>
          </div>
        </section>
      </div>
    </AppShell>
  );
}
