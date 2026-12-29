import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import {
  DEMO_REVIEWER,
  DEMO_USER,
  INITIAL_AUDIT_LOGS,
  INITIAL_TASK_PACKS,
  createDossierFromTask,
  createInitialTasks,
} from '../shared/demoData.ts';
import type {
  AuditLogEntry,
  ChatMessage,
  ContradictionRecord,
  EvidenceChallenge,
  EvidenceItem,
  InspectionTask,
  QualityDossier,
  ReviewComment,
  SupportedLanguage,
  TaskPack,
  UserProfile,
  UserRole,
  VoiceRecord,
} from '../shared/types.ts';
import { evaluateTaskDeterministically } from '../shared/verificationEngine.ts';
import {
  ADMIN_EMAIL,
  OperationType,
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  testConnection,
} from '../lib/firebase.ts';
import { fetchHealth, generateDossierNarrativeApi, type HealthStatus } from '../lib/apiClient.ts';

const STORAGE_KEY = 'fieldwise_ai_workspace_v1';

interface PersistedState {
  taskPacks: TaskPack[];
  tasks: InspectionTask[];
  dossiers: QualityDossier[];
  auditLogs: AuditLogEntry[];
  user: UserProfile | null;
}

function loadInitialState(): PersistedState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as PersistedState;
      if (Array.isArray(parsed.tasks) && Array.isArray(parsed.taskPacks) && parsed.taskPacks.length > 0) {
        return parsed;
      }
    }
  } catch {
    // Ignore invalid storage
  }
  const initialTasks = createInitialTasks();
  const initialDossiers = [
    createDossierFromTask(initialTasks[0]),
    createDossierFromTask(initialTasks[1]),
  ];
  return {
    taskPacks: INITIAL_TASK_PACKS,
    tasks: initialTasks,
    dossiers: initialDossiers,
    auditLogs: INITIAL_AUDIT_LOGS,
    user: null,
  };
}

interface AppContextValue {
  user: UserProfile | null;
  authReady: boolean;
  isDemoMode: boolean;
  health: HealthStatus | null;
  taskPacks: TaskPack[];
  tasks: InspectionTask[];
  dossiers: QualityDossier[];
  auditLogs: AuditLogEntry[];
  signInWithGoogle: () => Promise<void>;
  enterDemoMode: (role?: UserRole) => void;
  switchDemoRole: (role: UserRole) => void;
  logout: () => Promise<void>;
  updateUserProfile: (updates: Partial<UserProfile>) => Promise<void>;
  createTask: (params: {
    taskPackId: string;
    equipmentTag: string;
    facilityLocation: string;
    language: SupportedLanguage;
    title?: string;
    dataOrigin?: 'LIVE' | 'SIMULATED';
  }) => InspectionTask;
  getTaskById: (id: string) => InspectionTask | undefined;
  getTaskPackById: (id: string) => TaskPack;
  addVoiceRecord: (taskId: string, record: VoiceRecord) => void;
  addOrReplaceEvidence: (taskId: string, item: EvidenceItem, replaceId?: string) => void;
  addChallenge: (taskId: string, challenge: EvidenceChallenge) => void;
  addContradiction: (taskId: string, contradiction: ContradictionRecord) => void;
  addMessage: (taskId: string, message: ChatMessage) => void;
  setTaskStage: (taskId: string, stageIndex: number) => void;
  confirmTaskSummary: (taskId: string) => void;
  generateDossier: (taskId: string) => Promise<QualityDossier>;
  addReviewerAction: (params: {
    taskId: string;
    comment: string;
    action: ReviewComment['action'];
    targetId?: string;
  }) => { ok: boolean; error?: string };
  saveTaskPack: (pack: TaskPack) => { ok: boolean; error?: string };
  logAudit: (action: string, details: string, taskId?: string) => void;
  resetDemoData: () => void;
}

const AppContext = createContext<AppContextValue | undefined>(undefined);

function sanitizeForFirestore<T>(val: T): T {
  return JSON.parse(JSON.stringify(val));
}

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<PersistedState>(() => loadInitialState());
  const [authReady, setAuthReady] = useState(false);
  const [health, setHealth] = useState<HealthStatus | null>(null);

  const isDemoMode = Boolean(state.user?.isDemoUser);

  // Persist locally for instant resilience and demo mode
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Storage quota full (e.g. large base64 images) - keep in-memory state working
    }
  }, [state]);

  // Backend health probe + Firestore connection test
  useEffect(() => {
    fetchHealth()
      .then(setHealth)
      .catch(() =>
        setHealth({
          ok: false,
          geminiConfigured: false,
          services: {
            speechTranscription: 'SIMULATED_FALLBACK',
            visionAnalysis: 'PROCESSING_UNAVAILABLE_ON_LIVE',
            verificationEngine: 'DETERMINISTIC_ACTIVE',
          },
        })
      );
    void testConnection();
  }, []);

  // Subscribe to Firebase Auth changes
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      if (fbUser) {
        try {
          const userRef = doc(db, 'users', fbUser.uid);
          const snap = await getDoc(userRef);
          const defaultRole: UserRole =
            fbUser.email === ADMIN_EMAIL ? 'admin' : 'worker';
          let profile: UserProfile;
          if (snap.exists()) {
            const data = snap.data();
            profile = {
              uid: fbUser.uid,
              displayName: String(data.displayName || fbUser.displayName || 'Field User'),
              email: fbUser.email || '',
              role: (data.role as UserRole) || defaultRole,
              language: (data.language as SupportedLanguage) || 'en-US',
              facility: String(data.facility || 'Primary Industrial Site'),
              notificationsEnabled: Boolean(data.notificationsEnabled ?? true),
              isDemoUser: false,
            };
          } else {
            profile = {
              uid: fbUser.uid,
              displayName: fbUser.displayName || fbUser.email?.split('@')[0] || 'Field User',
              email: fbUser.email || '',
              role: defaultRole,
              language: 'en-US',
              facility: 'Primary Industrial Site',
              notificationsEnabled: true,
              isDemoUser: false,
            };
            await setDoc(userRef, {
              uid: profile.uid,
              displayName: profile.displayName,
              role: profile.role,
              language: profile.language,
              facility: profile.facility,
              notificationsEnabled: profile.notificationsEnabled,
              updatedAt: serverTimestamp(),
            });
          }

          setState((prev) => ({ ...prev, user: profile }));

          // Load user's live Firestore tasks if any
          const tasksQ = query(
            collection(db, 'tasks'),
            where('ownerId', '==', fbUser.uid),
            limit(25)
          );
          const taskSnaps = await getDocs(tasksQ);
          if (!taskSnaps.empty) {
            const loadedTasks: InspectionTask[] = [];
            taskSnaps.forEach((d) => {
              const p = d.data().payload as InspectionTask | undefined;
              if (p && p.id) loadedTasks.push(p);
            });
            if (loadedTasks.length > 0) {
              setState((prev) => {
                const map = new Map<string, InspectionTask>();
                prev.tasks.forEach((t) => map.set(t.id, t));
                loadedTasks.forEach((t) => map.set(t.id, t));
                return { ...prev, tasks: Array.from(map.values()) };
              });
            }
          }
        } catch (err) {
          console.error('Auth profile sync warning:', err);
        }
      }
      setAuthReady(true);
    });
    return unsub;
  }, []);

  const syncTaskToFirestore = useCallback(async (task: InspectionTask, owner: UserProfile | null) => {
    if (!owner || owner.isDemoUser || !auth.currentUser) return;
    if (task.dataOrigin === 'SIMULATED') return;
    try {
      const compactTask = sanitizeForFirestore({
        ...task,
        // Avoid storing huge inline data URLs inside Firestore 1MB docs
        evidence: task.evidence.map((e) => ({
          ...e,
          previewUrl: e.previewUrl.startsWith('data:') ? '' : e.previewUrl,
        })),
        voiceRecords: task.voiceRecords.map((v) => ({
          ...v,
          audioUrl: undefined,
        })),
      });
      await setDoc(doc(db, 'tasks', task.id), {
        id: task.id,
        ownerId: auth.currentUser.uid,
        taskCode: task.taskCode,
        taskPackVersion: task.taskPackVersion,
        workflowStatus: task.workflowStatus,
        dataOrigin: task.dataOrigin,
        payload: compactTask,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.WRITE, `tasks/${task.id}`);
      } catch {
        // Keep local state functional even if Firestore rejects/quota hits
      }
    }
  }, []);

  const getTaskPackById = useCallback(
    (id: string): TaskPack => {
      return state.taskPacks.find((p) => p.id === id) ?? state.taskPacks[0] ?? INITIAL_TASK_PACKS[0];
    },
    [state.taskPacks]
  );

  const logAudit = useCallback(
    (action: string, details: string, taskId?: string) => {
      setState((prev) => {
        const actor = prev.user ?? DEMO_USER;
        const entry: AuditLogEntry = {
          id: `AUD-${Date.now()}-${Math.floor(Math.random() * 999)}`,
          taskId,
          actorId: actor.uid,
          actorName: actor.displayName,
          actorRole: actor.role,
          action,
          details,
          timestamp: new Date().toISOString(),
          dataOrigin: actor.isDemoUser ? 'SIMULATED' : 'LIVE',
        };
        return {
          ...prev,
          auditLogs: [entry, ...prev.auditLogs].slice(0, 120),
        };
      });
    },
    []
  );

  const mutateTask = useCallback(
    (taskId: string, updater: (t: InspectionTask, pack: TaskPack) => InspectionTask) => {
      setState((prev) => {
        const idx = prev.tasks.findIndex((t) => t.id === taskId);
        if (idx === -1) return prev;
        const current = prev.tasks[idx];
        const pack = prev.taskPacks.find((p) => p.id === current.taskPackId) ?? prev.taskPacks[0];
        const draft = updater(current, pack);
        const { evaluations, workflowStatus, autoChallenges } = evaluateTaskDeterministically(draft, pack);

        // Merge any newly raised deterministic challenges (avoid duplicate IDs)
        const existingChallengeIds = new Set(draft.challenges.map((c) => c.id));
        const mergedChallenges = [
          ...draft.challenges,
          ...autoChallenges.filter((ac) => !existingChallengeIds.has(ac.id)),
        ];

        const finalDraft: InspectionTask = {
          ...draft,
          challenges: mergedChallenges,
          updatedAt: new Date().toISOString(),
        };
        const finalEval = evaluateTaskDeterministically(finalDraft, pack);
        const updatedTask: InspectionTask = {
          ...finalDraft,
          evaluations: finalEval.evaluations.length ? finalEval.evaluations : evaluations,
          workflowStatus: finalEval.workflowStatus || workflowStatus,
        };

        void syncTaskToFirestore(updatedTask, prev.user);

        const nextTasks = [...prev.tasks];
        nextTasks[idx] = updatedTask;
        return { ...prev, tasks: nextTasks };
      });
    },
    [syncTaskToFirestore]
  );

  const signInWithGoogle = useCallback(async () => {
    await signInWithPopup(auth, googleProvider);
  }, []);

  const enterDemoMode = useCallback((role: UserRole = 'worker') => {
    const profile: UserProfile =
      role === 'reviewer'
        ? { ...DEMO_REVIEWER, role: 'reviewer' }
        : { ...DEMO_USER, role };
    setState((prev) => ({ ...prev, user: profile }));
  }, []);

  const switchDemoRole = useCallback((role: UserRole) => {
    setState((prev) => {
      if (!prev.user?.isDemoUser) return prev;
      const base = role === 'reviewer' ? DEMO_REVIEWER : DEMO_USER;
      return {
        ...prev,
        user: {
          ...base,
          role,
          displayName:
            role === 'admin'
              ? 'Priya Natarajan (Admin Demo)'
              : role === 'supervisor'
                ? 'Ramesh Babu (Supervisor Demo)'
                : role === 'reviewer'
                  ? DEMO_REVIEWER.displayName
                  : DEMO_USER.displayName,
        },
      };
    });
  }, []);

  const logout = useCallback(async () => {
    if (auth.currentUser) {
      await signOut(auth);
    }
    setState((prev) => ({ ...prev, user: null }));
  }, []);

  const updateUserProfile = useCallback(async (updates: Partial<UserProfile>) => {
    setState((prev) => {
      if (!prev.user) return prev;
      const nextUser: UserProfile = {
        ...prev.user,
        ...updates,
        role: prev.user.isDemoUser ? (updates.role ?? prev.user.role) : prev.user.role,
      };
      if (!nextUser.isDemoUser && auth.currentUser) {
        void setDoc(
          doc(db, 'users', auth.currentUser.uid),
          {
            uid: auth.currentUser.uid,
            displayName: nextUser.displayName,
            role: nextUser.role,
            language: nextUser.language,
            facility: nextUser.facility,
            notificationsEnabled: nextUser.notificationsEnabled,
            updatedAt: serverTimestamp(),
          },
          { merge: true }
        ).catch(() => {});
      }
      return { ...prev, user: nextUser };
    });
  }, []);

  const createTask = useCallback(
    (params: {
      taskPackId: string;
      equipmentTag: string;
      facilityLocation: string;
      language: SupportedLanguage;
      title?: string;
      dataOrigin?: 'LIVE' | 'SIMULATED';
    }): InspectionTask => {
      const pack = state.taskPacks.find((p) => p.id === params.taskPackId) ?? state.taskPacks[0];
      const actor = state.user ?? DEMO_USER;
      const id = `TASK-${Date.now().toString().slice(-6)}`;
      const origin = params.dataOrigin ?? (actor.isDemoUser ? 'SIMULATED' : 'LIVE');
      const now = new Date().toISOString();
      const baseTask: InspectionTask = {
        id,
        taskCode: pack.code,
        taskPackId: pack.id,
        taskPackVersion: pack.version,
        title: params.title || `${pack.title} — ${params.equipmentTag}`,
        equipmentTag: params.equipmentTag.trim() || 'UNIT-NEW',
        facilityLocation: params.facilityLocation.trim() || actor.facility,
        workerId: actor.uid,
        workerName: actor.displayName,
        language: params.language,
        currentStageIndex: 0,
        workflowStatus: 'INCOMPLETE',
        workerConfirmed: false,
        createdAt: now,
        updatedAt: now,
        evidence: [],
        voiceRecords: [],
        challenges: [],
        contradictions: [],
        messages: [
          {
            id: `MSG-${Date.now()}`,
            role: 'assistant',
            text: `Loaded approved task pack ${pack.code} v${pack.version}. ${pack.requirements[0].id}: ${pack.requirements[0].promptQuestion}`,
            requirementId: pack.requirements[0].id,
            timestamp: now,
            kind: 'prompt',
          },
        ],
        evaluations: [],
        reviewerComments: [],
        dataOrigin: origin,
        notes: origin === 'SIMULATED' ? 'Created in Demonstration Mode.' : 'Live inspection session.',
      };
      const evaluated = evaluateTaskDeterministically(baseTask, pack);
      const readyTask: InspectionTask = {
        ...baseTask,
        evaluations: evaluated.evaluations,
        workflowStatus: evaluated.workflowStatus,
      };
      setState((prev) => ({
        ...prev,
        tasks: [readyTask, ...prev.tasks],
      }));
      void syncTaskToFirestore(readyTask, state.user);
      logAudit('TASK_CREATED', `Created ${readyTask.id} (${pack.code} v${pack.version}) for ${readyTask.equipmentTag}.`, readyTask.id);
      return readyTask;
    },
    [state.taskPacks, state.user, syncTaskToFirestore, logAudit]
  );

  const getTaskById = useCallback(
    (id: string) => state.tasks.find((t) => t.id === id),
    [state.tasks]
  );

  const addVoiceRecord = useCallback(
    (taskId: string, record: VoiceRecord) => {
      mutateTask(taskId, (t) => ({
        ...t,
        voiceRecords: [...t.voiceRecords, record],
      }));
      logAudit('VOICE_RECORD_ADDED', `Recorded ${record.processingMode} voice observation ${record.id} for ${record.requirementId}.`, taskId);
    },
    [mutateTask, logAudit]
  );

  const addOrReplaceEvidence = useCallback(
    (taskId: string, item: EvidenceItem, replaceId?: string) => {
      mutateTask(taskId, (t) => {
        const updatedEvidence = t.evidence.map((ev) => {
          if (replaceId && ev.id === replaceId) {
            return { ...ev, isActive: false, supersededById: item.id };
          }
          if (!replaceId && ev.requirementId === item.requirementId && ev.isActive && ev.type === item.type) {
            // Preserve previous evidence in immutable history!
            return { ...ev, isActive: false, supersededById: item.id };
          }
          return ev;
        });

        const isNewSharp =
          item.processingStatus !== 'PROCESSING_UNAVAILABLE' &&
          item.qualityAssessment.blurStatus !== 'BLURRED' &&
          item.qualityAssessment.visibility !== 'OBSCURED' &&
          item.qualityAssessment.targetObjectVisible &&
          item.qualityAssessment.relevantToRequirement;

        const updatedChallenges = t.challenges.map((ch) => {
          if (
            ch.requirementId === item.requirementId &&
            ch.status === 'OPEN' &&
            (ch.category === 'UNREADABLE_EVIDENCE' ||
              ch.category === 'MISSING_EVIDENCE' ||
              ch.category === 'IRRELEVANT_EVIDENCE' ||
              ch.category === 'INSUFFICIENT_EVIDENCE') &&
            isNewSharp
          ) {
            return {
              ...ch,
              status: 'ADDRESSED' as const,
              resolvedAt: new Date().toISOString(),
              resolutionNote: `Addressed by replacement upload ${item.id}. Previous evidence preserved in history.`,
            };
          }
          return ch;
        });

        return {
          ...t,
          evidence: [...updatedEvidence, { ...item, replacesEvidenceId: replaceId }],
          challenges: updatedChallenges,
        };
      });
      logAudit(
        replaceId ? 'EVIDENCE_REPLACED' : 'EVIDENCE_UPLOADED',
        `${item.id} (${item.filename}) attached to ${item.requirementId} [${item.processingStatus}].`,
        taskId
      );
    },
    [mutateTask, logAudit]
  );

  const addChallenge = useCallback(
    (taskId: string, challenge: EvidenceChallenge) => {
      mutateTask(taskId, (t) => {
        if (t.challenges.some((c) => c.id === challenge.id)) return t;
        return { ...t, challenges: [...t.challenges, challenge] };
      });
    },
    [mutateTask]
  );

  const addContradiction = useCallback(
    (taskId: string, contradiction: ContradictionRecord) => {
      mutateTask(taskId, (t) => {
        if (t.contradictions.some((c) => c.id === contradiction.id)) return t;
        const challenge: EvidenceChallenge = {
          id: `CH-${contradiction.id}`,
          taskId,
          requirementId: contradiction.requirementId,
          category: 'CONFLICTING_EVIDENCE',
          workerStatement: contradiction.statementA,
          evidenceReferenceId: contradiction.evidenceId,
          reason: contradiction.explanation,
          requestedAction: 'Submit clarifying evidence or escalate to an authorized technical reviewer.',
          status: 'OPEN',
          createdAt: new Date().toISOString(),
        };
        return {
          ...t,
          contradictions: [...t.contradictions, contradiction],
          challenges: t.challenges.some((c) => c.id === challenge.id)
            ? t.challenges
            : [...t.challenges, challenge],
        };
      });
      logAudit('CONTRADICTION_FLAGGED', `Flagged ${contradiction.id} on ${contradiction.requirementId}.`, taskId);
    },
    [mutateTask, logAudit]
  );

  const addMessage = useCallback(
    (taskId: string, message: ChatMessage) => {
      mutateTask(taskId, (t) => ({
        ...t,
        messages: [...t.messages, message],
      }));
    },
    [mutateTask]
  );

  const setTaskStage = useCallback(
    (taskId: string, stageIndex: number) => {
      mutateTask(taskId, (t, pack) => ({
        ...t,
        currentStageIndex: Math.max(0, Math.min(stageIndex, pack.requirements.length - 1)),
      }));
    },
    [mutateTask]
  );

  const confirmTaskSummary = useCallback(
    (taskId: string) => {
      mutateTask(taskId, (t) => ({
        ...t,
        workerConfirmed: true,
        completedAt: new Date().toISOString(),
      }));
      logAudit('WORKER_CONFIRMED', `Worker confirmed mandatory evidence summary on ${taskId}.`, taskId);
    },
    [mutateTask, logAudit]
  );

  const generateDossier = useCallback(
    async (taskId: string): Promise<QualityDossier> => {
      const task = state.tasks.find((t) => t.id === taskId);
      if (!task) throw new Error('Task not found');

      const summaryLines = task.evaluations
        .map((e) => `${e.requirementId} (${e.title}): ${e.status} — ${e.rationale}`)
        .join('\n');

      let narrative: string | undefined;
      let mode: 'GEMINI_LIVE' | 'DETERMINISTIC_TEMPLATE' = 'DETERMINISTIC_TEMPLATE';

      try {
        const res = await generateDossierNarrativeApi({
          taskCode: task.taskCode,
          taskPackVersion: task.taskPackVersion,
          equipmentTag: task.equipmentTag,
          workflowStatus: task.workflowStatus,
          evaluationsSummary: summaryLines,
          openChallenges: task.challenges.filter((c) => c.status === 'OPEN').length,
          unresolvedContradictions: task.contradictions.filter((c) => c.status !== 'RESOLVED_BY_REVIEWER').length,
        });
        narrative = res.narrative;
        mode = res.mode;
      } catch {
        mode = 'DETERMINISTIC_TEMPLATE';
      }

      const dossier = createDossierFromTask(task, narrative, mode);
      setState((prev) => {
        const nextTasks = prev.tasks.map((t) =>
          t.id === taskId ? { ...t, dossierId: dossier.id } : t
        );
        const existingIdx = prev.dossiers.findIndex((d) => d.id === dossier.id);
        const nextDossiers =
          existingIdx >= 0
            ? prev.dossiers.map((d, i) => (i === existingIdx ? dossier : d))
            : [dossier, ...prev.dossiers];
        return { ...prev, tasks: nextTasks, dossiers: nextDossiers };
      });
      logAudit('DOSSIER_GENERATED', `Generated ${dossier.dossierNumber} (${dossier.workflowStatus}).`, taskId);
      return dossier;
    },
    [state.tasks, logAudit]
  );

  const addReviewerAction = useCallback(
    (params: {
      taskId: string;
      comment: string;
      action: ReviewComment['action'];
      targetId?: string;
    }): { ok: boolean; error?: string } => {
      const actor = state.user;
      if (!actor || !['reviewer', 'supervisor', 'admin'].includes(actor.role)) {
        return {
          ok: false,
          error: 'Role permission denied: only authorized Reviewer, Supervisor, or Admin roles can perform review actions.',
        };
      }
      const reviewEntry: ReviewComment = {
        id: `RC-${Date.now()}`,
        authorId: actor.uid,
        authorName: actor.displayName,
        authorRole: actor.role,
        comment: params.comment,
        action: params.action,
        targetId: params.targetId,
        timestamp: new Date().toISOString(),
      };
      mutateTask(params.taskId, (t) => {
        let challenges = t.challenges;
        let contradictions = t.contradictions;

        if (params.action === 'RESOLVE_CHALLENGE' && params.targetId) {
          challenges = challenges.map((ch) =>
            ch.id === params.targetId
              ? {
                  ...ch,
                  status: 'DISMISSED_BY_REVIEWER' as const,
                  resolvedAt: new Date().toISOString(),
                  resolutionNote: `Resolved by ${actor.displayName}: ${params.comment}`,
                }
              : ch
          );
          contradictions = contradictions.map((ct) =>
            params.targetId?.includes(ct.id) || ct.id === params.targetId
              ? {
                  ...ct,
                  status: 'RESOLVED_BY_REVIEWER' as const,
                  resolutionNote: `${actor.displayName}: ${params.comment}`,
                }
              : ct
          );
        } else if (params.action === 'MAINTAIN_CHALLENGE' && params.targetId) {
          challenges = challenges.map((ch) =>
            ch.id === params.targetId ? { ...ch, status: 'ESCALATED' as const } : ch
          );
        }

        return {
          ...t,
          challenges,
          contradictions,
          reviewerComments: [...t.reviewerComments, reviewEntry],
          reviewedBy: params.action === 'MARK_REVIEWED' ? actor.displayName : t.reviewedBy,
          reviewedAt: params.action === 'MARK_REVIEWED' ? new Date().toISOString() : t.reviewedAt,
        };
      });

      // Mirror reviewer updates into matching dossier
      setState((prev) => ({
        ...prev,
        dossiers: prev.dossiers.map((d) =>
          d.taskId === params.taskId
            ? {
                ...d,
                reviewerComments: [...d.reviewerComments, reviewEntry],
                reviewedBy: params.action === 'MARK_REVIEWED' ? actor.displayName : d.reviewedBy,
                reviewedAt: params.action === 'MARK_REVIEWED' ? new Date().toISOString() : d.reviewedAt,
              }
            : d
        ),
      }));

      logAudit(`REVIEWER_${params.action}`, `${actor.displayName}: ${params.comment}`, params.taskId);
      return { ok: true };
    },
    [state.user, mutateTask, logAudit]
  );

  const saveTaskPack = useCallback(
    (pack: TaskPack): { ok: boolean; error?: string } => {
      const actor = state.user;
      if (!actor || actor.role !== 'admin') {
        return {
          ok: false,
          error: 'Role permission denied: only Administrator role can create or modify task packs.',
        };
      }
      setState((prev) => {
        const exists = prev.taskPacks.some((p) => p.id === pack.id);
        const nextPacks = exists
          ? prev.taskPacks.map((p) => (p.id === pack.id ? pack : p))
          : [pack, ...prev.taskPacks];
        return { ...prev, taskPacks: nextPacks };
      });
      logAudit('TASK_PACK_SAVED', `Saved ${pack.code} v${pack.version} (active: ${pack.active}).`);
      return { ok: true };
    },
    [state.user, logAudit]
  );

  const resetDemoData = useCallback(() => {
    const freshTasks = createInitialTasks();
    const freshDossiers = [
      createDossierFromTask(freshTasks[0]),
      createDossierFromTask(freshTasks[1]),
    ];
    setState((prev) => ({
      ...prev,
      taskPacks: INITIAL_TASK_PACKS,
      tasks: freshTasks,
      dossiers: freshDossiers,
      auditLogs: INITIAL_AUDIT_LOGS,
    }));
  }, []);

  const value = useMemo<AppContextValue>(
    () => ({
      user: state.user,
      authReady,
      isDemoMode,
      health,
      taskPacks: state.taskPacks,
      tasks: state.tasks,
      dossiers: state.dossiers,
      auditLogs: state.auditLogs,
      signInWithGoogle,
      enterDemoMode,
      switchDemoRole,
      logout,
      updateUserProfile,
      createTask,
      getTaskById,
      getTaskPackById,
      addVoiceRecord,
      addOrReplaceEvidence,
      addChallenge,
      addContradiction,
      addMessage,
      setTaskStage,
      confirmTaskSummary,
      generateDossier,
      addReviewerAction,
      saveTaskPack,
      logAudit,
      resetDemoData,
    }),
    [
      state,
      authReady,
      isDemoMode,
      health,
      signInWithGoogle,
      enterDemoMode,
      switchDemoRole,
      logout,
      updateUserProfile,
      createTask,
      getTaskById,
      getTaskPackById,
      addVoiceRecord,
      addOrReplaceEvidence,
      addChallenge,
      addContradiction,
      addMessage,
      setTaskStage,
      confirmTaskSummary,
      generateDossier,
      addReviewerAction,
      saveTaskPack,
      logAudit,
      resetDemoData,
    ]
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
