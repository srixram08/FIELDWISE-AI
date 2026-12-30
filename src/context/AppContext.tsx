import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
} from 'firebase/auth';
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
import { evaluateTaskDeterministically, makeUniqueId } from '../shared/verificationEngine.ts';
import { sealDossierProvenance } from '../shared/provenance.ts';
import {
  ADMIN_EMAIL,
  OperationType,
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  testConnection,
} from '../lib/firebase.ts';
import {
  analyzeMediaApi,
  fetchHealth,
  generateDossierNarrativeApi,
  interpretSpeechApi,
  type HealthStatus,
} from '../lib/apiClient.ts';
import {
  countQueuedCaptures,
  listQueuedCaptures,
  removeQueuedCapture,
  type QueuedEvidencePayload,
  type QueuedVoicePayload,
} from '../lib/offlineQueue.ts';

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

function stripLargeDataUrls(state: PersistedState): PersistedState {
  return {
    ...state,
    tasks: state.tasks.map((t) => ({
      ...t,
      evidence: t.evidence.map((e) => ({
        ...e,
        previewUrl: e.previewUrl.startsWith('data:') ? '' : e.previewUrl,
      })),
      voiceRecords: t.voiceRecords.map((v) => ({
        ...v,
        audioUrl: undefined,
      })),
    })),
    dossiers: state.dossiers.map((d) => ({
      ...d,
      evidence: d.evidence.map((e) => ({
        ...e,
        previewUrl: e.previewUrl.startsWith('data:') ? '' : e.previewUrl,
      })),
      voiceRecords: d.voiceRecords.map((v) => ({
        ...v,
        audioUrl: undefined,
      })),
    })),
  };
}

function sanitizeForFirestore<T>(val: T): T {
  return JSON.parse(JSON.stringify(val));
}

function compactTaskForFirestore(task: InspectionTask): InspectionTask {
  return sanitizeForFirestore({
    ...task,
    // Keep Firestore documents well below the 1 MB limit
    evidence: task.evidence.map((e) => ({
      ...e,
      previewUrl: e.previewUrl.startsWith('data:') ? '' : e.previewUrl,
    })),
    voiceRecords: task.voiceRecords.map((v) => ({
      ...v,
      audioUrl: undefined,
    })),
  });
}

function compactDossierForFirestore(dossier: QualityDossier): QualityDossier {
  return sanitizeForFirestore({
    ...dossier,
    evidence: dossier.evidence.map((e) => ({
      ...e,
      previewUrl: e.previewUrl.startsWith('data:') ? '' : e.previewUrl,
    })),
    voiceRecords: dossier.voiceRecords.map((v) => ({
      ...v,
      audioUrl: undefined,
    })),
  });
}

function sanitizeFirestoreId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  return cleaned || makeUniqueId('ID');
}

interface AppContextValue {
  user: UserProfile | null;
  authReady: boolean;
  isDemoMode: boolean;
  health: HealthStatus | null;
  syncError: string | null;
  clearSyncError: () => void;
  isOnline: boolean;
  offlineQueueCount: number;
  syncingOfflineQueue: boolean;
  refreshOfflineQueue: () => Promise<void>;
  syncOfflineQueue: () => Promise<{ synced: number; failed: number }>;
  taskPacks: TaskPack[];
  tasks: InspectionTask[];
  dossiers: QualityDossier[];
  auditLogs: AuditLogEntry[];
  signInWithGoogle: () => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  registerWithEmail: (displayName: string, email: string, password: string) => Promise<void>;
  enterDemoMode: (role?: UserRole) => void;
  switchDemoRole: (role: UserRole) => void;
  logout: () => Promise<void>;
  updateUserProfile: (updates: Partial<UserProfile>) => Promise<{ ok: boolean; error?: string }>;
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

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<PersistedState>(() => loadInitialState());
  const stateRef = useRef<PersistedState>(state);
  const [authReady, setAuthReady] = useState(false);
  const [health, setHealth] = useState<HealthStatus | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [offlineQueueCount, setOfflineQueueCount] = useState<number>(0);
  const [syncingOfflineQueue, setSyncingOfflineQueue] = useState<boolean>(false);

  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  const refreshOfflineQueue = useCallback(async () => {
    const count = await countQueuedCaptures();
    setOfflineQueueCount(count);
  }, []);

  useEffect(() => {
    void refreshOfflineQueue();
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, [refreshOfflineQueue]);

  const clearSyncError = useCallback(() => setSyncError(null), []);
  const isDemoMode = Boolean(state.user?.isDemoUser);

  // Persist locally with quota-safe fallback (strips large inline base64 previews if quota exceeded)
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(stripLargeDataUrls(state)));
      } catch {
        // Keep in-memory state working
      }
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

  // Firestore write helpers (always called OUTSIDE React setState updaters)
  const reportSyncError = useCallback((contextLabel: string, err: unknown) => {
    const raw = err instanceof Error ? err.message : String(err);
    setSyncError(`Cloud sync failed (${contextLabel}): ${raw.slice(0, 140)}`);
  }, []);

  const syncTaskToFirestore = useCallback(
    async (task: InspectionTask, owner: UserProfile | null) => {
      if (!owner || owner.isDemoUser || !auth.currentUser) return;
      if (task.dataOrigin === 'SIMULATED') return;
      try {
        const ownerId =
          task.workerId && /^[a-zA-Z0-9_-]{1,128}$/.test(task.workerId) && owner.role !== 'worker'
            ? task.workerId
            : auth.currentUser.uid;
        await setDoc(doc(db, 'tasks', sanitizeFirestoreId(task.id)), {
          id: sanitizeFirestoreId(task.id),
          ownerId,
          taskCode: task.taskCode.slice(0, 40),
          taskPackVersion: task.taskPackVersion.slice(0, 20),
          workflowStatus: task.workflowStatus,
          dataOrigin: task.dataOrigin,
          payload: compactTaskForFirestore(task),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        reportSyncError(`task ${task.id}`, err);
        try {
          handleFirestoreError(err, OperationType.WRITE, `tasks/${task.id}`);
        } catch {
          // Handled via syncError banner
        }
      }
    },
    [reportSyncError]
  );

  const syncDossierToFirestore = useCallback(
    async (dossier: QualityDossier, owner: UserProfile | null, ownerIdOverride?: string) => {
      if (!owner || owner.isDemoUser || !auth.currentUser) return;
      if (dossier.dataOrigin === 'SIMULATED') return;
      try {
        const dossierId = sanitizeFirestoreId(dossier.id);
        const taskId = sanitizeFirestoreId(dossier.taskId);
        const ownerId = ownerIdOverride && /^[a-zA-Z0-9_-]{1,128}$/.test(ownerIdOverride)
          ? ownerIdOverride
          : auth.currentUser.uid;
        await setDoc(doc(db, 'dossiers', dossierId), {
          id: dossierId,
          ownerId,
          taskId,
          workflowStatus: dossier.workflowStatus,
          payload: compactDossierForFirestore(dossier),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        reportSyncError(`dossier ${dossier.id}`, err);
        try {
          handleFirestoreError(err, OperationType.WRITE, `dossiers/${dossier.id}`);
        } catch {
          // Handled via syncError banner
        }
      }
    },
    [reportSyncError]
  );

  const syncTaskPackToFirestore = useCallback(
    async (pack: TaskPack, owner: UserProfile | null) => {
      if (!owner || owner.isDemoUser || !auth.currentUser || owner.role !== 'admin') return;
      try {
        const packId = sanitizeFirestoreId(pack.id);
        await setDoc(doc(db, 'taskPacks', packId), {
          id: packId,
          code: pack.code.slice(0, 40),
          version: pack.version.slice(0, 20),
          title: pack.title.slice(0, 200),
          active: pack.active,
          ownerId: auth.currentUser.uid,
          payload: sanitizeForFirestore(pack),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        reportSyncError(`task pack ${pack.code}`, err);
      }
    },
    [reportSyncError]
  );

  const syncAuditLogToFirestore = useCallback(
    async (entry: AuditLogEntry, owner: UserProfile | null) => {
      if (!owner || owner.isDemoUser || !auth.currentUser) return;
      try {
        const logId = sanitizeFirestoreId(entry.id);
        const docBody: Record<string, unknown> = {
          id: logId,
          actorId: auth.currentUser.uid,
          action: entry.action.slice(0, 80),
          details: entry.details.slice(0, 600),
          createdAt: serverTimestamp(),
        };
        if (entry.taskId) {
          docBody.taskId = sanitizeFirestoreId(entry.taskId);
        }
        await setDoc(doc(db, 'auditLogs', logId), docBody);
      } catch (err) {
        reportSyncError('audit log', err);
      }
    },
    [reportSyncError]
  );

  // Subscribe to Firebase Auth changes & load live Firestore collections
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      if (fbUser) {
        try {
          const userRef = doc(db, 'users', fbUser.uid);
          const snap = await getDoc(userRef);
          const defaultRole: UserRole = fbUser.email === ADMIN_EMAIL ? 'admin' : 'worker';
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

          const isElevated = ['reviewer', 'supervisor', 'admin'].includes(profile.role);

          const [taskRes, dossierRes, packRes, auditRes] = await Promise.allSettled([
            getDocs(
              isElevated
                ? query(collection(db, 'tasks'), limit(50))
                : query(collection(db, 'tasks'), where('ownerId', '==', fbUser.uid), limit(50))
            ),
            getDocs(
              isElevated
                ? query(collection(db, 'dossiers'), limit(50))
                : query(collection(db, 'dossiers'), where('ownerId', '==', fbUser.uid), limit(50))
            ),
            getDocs(
              profile.role === 'admin'
                ? query(collection(db, 'taskPacks'), limit(30))
                : query(collection(db, 'taskPacks'), where('active', '==', true), limit(30))
            ),
            getDocs(
              isElevated
                ? query(collection(db, 'auditLogs'), limit(100))
                : query(collection(db, 'auditLogs'), where('actorId', '==', fbUser.uid), limit(60))
            ),
          ]);

          const loadedTasks: InspectionTask[] = [];
          if (taskRes.status === 'fulfilled') {
            taskRes.value.forEach((d) => {
              const p = d.data().payload as InspectionTask | undefined;
              if (p && p.id) loadedTasks.push(p);
            });
          }

          const loadedDossiers: QualityDossier[] = [];
          if (dossierRes.status === 'fulfilled') {
            dossierRes.value.forEach((d) => {
              const p = d.data().payload as QualityDossier | undefined;
              if (p && p.id) loadedDossiers.push(p);
            });
          }

          const loadedPacks: TaskPack[] = [];
          if (packRes.status === 'fulfilled') {
            packRes.value.forEach((d) => {
              const p = d.data().payload as TaskPack | undefined;
              if (p && p.id) loadedPacks.push(p);
            });
          }

          const loadedAudits: AuditLogEntry[] = [];
          if (auditRes.status === 'fulfilled') {
            auditRes.value.forEach((d) => {
              const data = d.data();
              const createdAt = data.createdAt?.toDate ? data.createdAt.toDate().toISOString() : new Date().toISOString();
              loadedAudits.push({
                id: String(data.id || d.id),
                taskId: data.taskId ? String(data.taskId) : undefined,
                actorId: String(data.actorId || ''),
                actorName: String(data.actorId === fbUser.uid ? profile.displayName : 'Team Member'),
                actorRole: data.actorId === fbUser.uid ? profile.role : 'worker',
                action: String(data.action || 'EVENT'),
                details: String(data.details || ''),
                timestamp: createdAt,
                dataOrigin: 'LIVE',
              });
            });
          }

          const anyLoadFailed = [taskRes, dossierRes, packRes, auditRes].some((r) => r.status === 'rejected');
          if (anyLoadFailed) {
            setSyncError('Some cloud records could not be loaded from Firestore. Verify connection or permissions.');
          }

          if (loadedTasks.length || loadedDossiers.length || loadedPacks.length || loadedAudits.length) {
            setState((prev) => {
              const taskMap = new Map<string, InspectionTask>();
              prev.tasks.forEach((t) => taskMap.set(t.id, t));
              loadedTasks.forEach((t) => taskMap.set(t.id, t));

              const dossierMap = new Map<string, QualityDossier>();
              prev.dossiers.forEach((d) => dossierMap.set(d.id, d));
              loadedDossiers.forEach((d) => dossierMap.set(d.id, d));

              const packMap = new Map<string, TaskPack>();
              prev.taskPacks.forEach((p) => packMap.set(p.id, p));
              loadedPacks.forEach((p) => packMap.set(p.id, p));

              const auditMap = new Map<string, AuditLogEntry>();
              prev.auditLogs.forEach((a) => auditMap.set(a.id, a));
              loadedAudits.forEach((a) => auditMap.set(a.id, a));

              const sortedAudits = Array.from(auditMap.values())
                .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
                .slice(0, 150);

              return {
                ...prev,
                tasks: Array.from(taskMap.values()),
                dossiers: Array.from(dossierMap.values()),
                taskPacks: Array.from(packMap.values()),
                auditLogs: sortedAudits,
              };
            });
          }
        } catch (err) {
          console.error('Auth profile sync warning:', err);
          reportSyncError('profile load', err);
        }
      }
      setAuthReady(true);
    });
    return unsub;
  }, [reportSyncError]);

  const getTaskPackById = useCallback(
    (id: string): TaskPack => {
      return state.taskPacks.find((p) => p.id === id) ?? state.taskPacks[0] ?? INITIAL_TASK_PACKS[0];
    },
    [state.taskPacks]
  );

  const logAudit = useCallback(
    (action: string, details: string, taskId?: string) => {
      const current = stateRef.current;
      const actor = current.user ?? DEMO_USER;
      const entry: AuditLogEntry = {
        id: makeUniqueId('AUD'),
        taskId,
        actorId: actor.uid,
        actorName: actor.displayName,
        actorRole: actor.role,
        action,
        details,
        timestamp: new Date().toISOString(),
        dataOrigin: actor.isDemoUser ? 'SIMULATED' : 'LIVE',
      };
      setState((prev) => ({
        ...prev,
        auditLogs: [entry, ...prev.auditLogs].slice(0, 150),
      }));
      void syncAuditLogToFirestore(entry, current.user);
    },
    [syncAuditLogToFirestore]
  );

  // Computes updated task outside React's updater so Firestore sync runs exactly once (StrictMode-safe)
  const mutateTask = useCallback(
    (taskId: string, updater: (t: InspectionTask, pack: TaskPack) => InspectionTask): InspectionTask | null => {
      const currentState = stateRef.current;
      const idx = currentState.tasks.findIndex((t) => t.id === taskId);
      if (idx === -1) return null;

      const currentTask = currentState.tasks[idx];
      const pack = currentState.taskPacks.find((p) => p.id === currentTask.taskPackId) ?? currentState.taskPacks[0];
      const draft = updater(currentTask, pack);

      const firstEval = evaluateTaskDeterministically(draft, pack);
      const existingChallengeIds = new Set(draft.challenges.map((c) => c.id));
      const newChallenges = firstEval.autoChallenges.filter((ac) => !existingChallengeIds.has(ac.id));

      let updatedTask: InspectionTask;
      if (newChallenges.length > 0) {
        const finalDraft: InspectionTask = {
          ...draft,
          challenges: [...draft.challenges, ...newChallenges],
          updatedAt: new Date().toISOString(),
        };
        const secondEval = evaluateTaskDeterministically(finalDraft, pack);
        updatedTask = {
          ...finalDraft,
          evaluations: secondEval.evaluations,
          workflowStatus: secondEval.workflowStatus,
        };
      } else {
        updatedTask = {
          ...draft,
          updatedAt: new Date().toISOString(),
          evaluations: firstEval.evaluations,
          workflowStatus: firstEval.workflowStatus,
        };
      }

      const nextTasks = [...currentState.tasks];
      nextTasks[idx] = updatedTask;
      stateRef.current = { ...currentState, tasks: nextTasks };

      setState((prev) => ({
        ...prev,
        tasks: prev.tasks.map((t) => (t.id === taskId ? updatedTask : t)),
      }));

      void syncTaskToFirestore(updatedTask, currentState.user);
      return updatedTask;
    },
    [syncTaskToFirestore]
  );

  const signInWithGoogle = useCallback(async () => {
    await signInWithPopup(auth, googleProvider);
  }, []);

  const signInWithEmail = useCallback(async (email: string, password: string) => {
    await signInWithEmailAndPassword(auth, email.trim(), password);
  }, []);

  const registerWithEmail = useCallback(async (displayName: string, email: string, password: string) => {
    const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
    if (displayName.trim()) {
      await updateProfile(cred.user, { displayName: displayName.trim() });
    }
  }, []);

  const enterDemoMode = useCallback((role: UserRole = 'worker') => {
    const profile: UserProfile =
      role === 'reviewer' ? { ...DEMO_REVIEWER, role: 'reviewer' } : { ...DEMO_USER, role };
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
    setSyncError(null);
    setState((prev) => ({ ...prev, user: null }));
  }, []);

  const updateUserProfile = useCallback(
    async (updates: Partial<UserProfile>): Promise<{ ok: boolean; error?: string }> => {
      const current = stateRef.current;
      if (!current.user) return { ok: false, error: 'No active user session.' };

      const nextUser: UserProfile = {
        ...current.user,
        ...updates,
        role: current.user.isDemoUser ? (updates.role ?? current.user.role) : current.user.role,
      };

      if (!nextUser.isDemoUser && auth.currentUser) {
        try {
          await setDoc(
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
          );
        } catch (err) {
          reportSyncError('profile preferences', err);
          return {
            ok: false,
            error: err instanceof Error ? err.message : 'Failed to save preferences to Firestore.',
          };
        }
      }

      setState((prev) => ({ ...prev, user: nextUser }));
      return { ok: true };
    },
    [reportSyncError]
  );

  const createTask = useCallback(
    (params: {
      taskPackId: string;
      equipmentTag: string;
      facilityLocation: string;
      language: SupportedLanguage;
      title?: string;
      dataOrigin?: 'LIVE' | 'SIMULATED';
    }): InspectionTask => {
      const current = stateRef.current;
      const pack = current.taskPacks.find((p) => p.id === params.taskPackId) ?? current.taskPacks[0];
      const actor = current.user ?? DEMO_USER;
      const id = makeUniqueId('TASK');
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
            id: makeUniqueId('MSG'),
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
      stateRef.current = { ...current, tasks: [readyTask, ...current.tasks] };
      setState((prev) => ({
        ...prev,
        tasks: [readyTask, ...prev.tasks],
      }));
      void syncTaskToFirestore(readyTask, current.user);
      logAudit('TASK_CREATED', `Created ${readyTask.id} (${pack.code} v${pack.version}) for ${readyTask.equipmentTag}.`, readyTask.id);
      return readyTask;
    },
    [syncTaskToFirestore, logAudit]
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
      mutateTask(taskId, (t, pack) => {
        const updatedEvidence = t.evidence.map((ev) => {
          if (replaceId && ev.id === replaceId) {
            return { ...ev, isActive: false, supersededById: item.id };
          }
          if (!replaceId && ev.requirementId === item.requirementId && ev.isActive && ev.type === item.type) {
            // Preserve previous evidence in immutable history
            return { ...ev, isActive: false, supersededById: item.id };
          }
          return ev;
        });

        const nextEvidence = [...updatedEvidence, { ...item, replacesEvidenceId: replaceId }];
        const req = pack.requirements.find((r) => r.id === item.requirementId);
        const requiredMediaTypes = req
          ? req.requiredEvidenceTypes.filter((rt): rt is 'photo' | 'document' => rt === 'photo' || rt === 'document')
          : [];
        const allRequiredTypesPresent =
          requiredMediaTypes.length === 0 ||
          requiredMediaTypes.every((rt) =>
            nextEvidence.some((ev) => ev.requirementId === item.requirementId && ev.isActive && ev.type === rt)
          );

        const isNewSharp =
          item.processingStatus !== 'PROCESSING_UNAVAILABLE' &&
          item.qualityAssessment.blurStatus !== 'BLURRED' &&
          item.qualityAssessment.visibility !== 'OBSCURED' &&
          item.qualityAssessment.targetObjectVisible &&
          item.qualityAssessment.relevantToRequirement;

        const updatedChallenges = t.challenges.map((ch) => {
          if (ch.requirementId !== item.requirementId || ch.status !== 'OPEN' || !isNewSharp) {
            return ch;
          }
          if (ch.category === 'MISSING_EVIDENCE' && allRequiredTypesPresent) {
            return {
              ...ch,
              status: 'ADDRESSED' as const,
              resolvedAt: new Date().toISOString(),
              resolutionNote: `Addressed by upload ${item.id} satisfying required media types.`,
            };
          }
          if (
            ch.category === 'UNREADABLE_EVIDENCE' ||
            ch.category === 'IRRELEVANT_EVIDENCE' ||
            ch.category === 'INSUFFICIENT_EVIDENCE'
          ) {
            const refEv = ch.evidenceReferenceId
              ? t.evidence.find((e) => e.id === ch.evidenceReferenceId)
              : undefined;
            const resolvesReferenced =
              !ch.evidenceReferenceId ||
              ch.evidenceReferenceId === replaceId ||
              (refEv && refEv.type === item.type);
            if (resolvesReferenced) {
              return {
                ...ch,
                status: 'ADDRESSED' as const,
                resolvedAt: new Date().toISOString(),
                resolutionNote: `Addressed by replacement upload ${item.id}. Previous evidence preserved in history.`,
              };
            }
          }
          return ch;
        });

        return {
          ...t,
          evidence: nextEvidence,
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
      const current = stateRef.current;
      const task = current.tasks.find((t) => t.id === taskId);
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

      const rawDossier = createDossierFromTask(task, narrative, mode);
      let dossier = rawDossier;
      try {
        dossier = await sealDossierProvenance(rawDossier);
      } catch {
        // Leave unsealed if Web Crypto is unavailable rather than fabricating a hash
      }
      const updatedTask: InspectionTask = { ...task, dossierId: dossier.id, updatedAt: new Date().toISOString() };

      setState((prev) => {
        const nextTasks = prev.tasks.map((t) => (t.id === taskId ? updatedTask : t));
        const existingIdx = prev.dossiers.findIndex((d) => d.id === dossier.id);
        const nextDossiers =
          existingIdx >= 0
            ? prev.dossiers.map((d, i) => (i === existingIdx ? dossier : d))
            : [dossier, ...prev.dossiers];
        return { ...prev, tasks: nextTasks, dossiers: nextDossiers };
      });

      void syncTaskToFirestore(updatedTask, current.user);
      void syncDossierToFirestore(dossier, current.user, task.workerId);
      logAudit(
        'DOSSIER_GENERATED',
        `Generated ${dossier.dossierNumber} (${dossier.workflowStatus}${
          dossier.provenanceDigest ? ` · SHA-256 ${dossier.provenanceDigest.slice(0, 10)}` : ''
        }).`,
        taskId
      );
      return dossier;
    },
    [syncTaskToFirestore, syncDossierToFirestore, logAudit]
  );

  const syncOfflineQueue = useCallback(async (): Promise<{ synced: number; failed: number }> => {
    if (syncingOfflineQueue || (typeof navigator !== 'undefined' && !navigator.onLine)) {
      return { synced: 0, failed: 0 };
    }
    setSyncingOfflineQueue(true);
    let synced = 0;
    let failed = 0;
    try {
      const queued = await listQueuedCaptures();
      for (const entry of queued) {
        const taskExists = stateRef.current.tasks.some((t) => t.id === entry.taskId);
        if (!taskExists) {
          await removeQueuedCapture(entry.id);
          continue;
        }
        try {
          if (entry.kind === 'evidence') {
            const p = entry.payload as QueuedEvidencePayload;
            const analyzed = await analyzeMediaApi({
              base64Data: p.base64Data,
              mimeType: p.mimeType,
              filename: p.filename,
              requirementId: entry.requirementId,
              requirementTitle: p.requirementTitle,
              requirementDescription: p.requirementDescription,
            });
            const cacheTag = analyzed.cacheHit ? ' · cached duplicate' : '';
            addOrReplaceEvidence(
              entry.taskId,
              {
                id: makeUniqueId('EV'),
                taskId: entry.taskId,
                requirementId: entry.requirementId,
                type: p.mimeType === 'application/pdf' ? 'document' : 'photo',
                filename: p.filename,
                mimeType: p.mimeType,
                fileSizeBytes: p.fileSizeBytes,
                previewUrl: p.dataUrl,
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
                sourceReference: `Synced offline capture (Gemini Live Vision${cacheTag})${p.precheckNote ? ` · ${p.precheckNote}` : ''}`,
                isActive: true,
                dataOrigin: 'LIVE',
                contentSha256: p.contentSha256,
              },
              p.evidenceId
            );
          } else {
            const p = entry.payload as QueuedVoicePayload;
            const interpreted = await interpretSpeechApi({
              transcript: p.rawTranscript,
              language: p.language,
              requirementId: entry.requirementId,
              requirementTitle: p.requirementTitle,
              requirementDescription: p.requirementDescription,
              allowLocalFallback: true,
            });
            addVoiceRecord(entry.taskId, {
              id: makeUniqueId('V'),
              taskId: entry.taskId,
              requirementId: entry.requirementId,
              language: p.language as SupportedLanguage,
              detectedLanguage: interpreted.result.detectedLanguage,
              rawTranscript: p.rawTranscript,
              observations: interpreted.result.observations.map((o) => ({
                ...o,
                id: makeUniqueId('OBS'),
                requirementId: entry.requirementId,
              })),
              uncertainSpeechDetected: interpreted.result.uncertainSpeechDetected,
              clarificationPrompt: interpreted.result.clarificationPrompt,
              processingMode: interpreted.processingMode,
              timestamp: new Date().toISOString(),
              dataOrigin: 'LIVE',
            });
          }
          await removeQueuedCapture(entry.id);
          synced += 1;
        } catch {
          failed += 1;
        }
      }
      if (synced > 0) {
        logAudit('OFFLINE_QUEUE_SYNCED', `Synced ${synced} queued capture(s) (${failed} remaining).`);
      }
      return { synced, failed };
    } finally {
      await refreshOfflineQueue();
      setSyncingOfflineQueue(false);
    }
  }, [syncingOfflineQueue, addOrReplaceEvidence, addVoiceRecord, logAudit, refreshOfflineQueue]);

  const addReviewerAction = useCallback(
    (params: {
      taskId: string;
      comment: string;
      action: ReviewComment['action'];
      targetId?: string;
    }): { ok: boolean; error?: string } => {
      const current = stateRef.current;
      const actor = current.user;
      if (!actor || !['reviewer', 'supervisor', 'admin'].includes(actor.role)) {
        return {
          ok: false,
          error: 'Role permission denied: only authorized Reviewer, Supervisor, or Admin roles can perform review actions.',
        };
      }
      const reviewEntry: ReviewComment = {
        id: makeUniqueId('RC'),
        authorId: actor.uid,
        authorName: actor.displayName,
        authorRole: actor.role,
        comment: params.comment,
        action: params.action,
        targetId: params.targetId,
        timestamp: new Date().toISOString(),
      };

      const updatedTask = mutateTask(params.taskId, (t) => {
        let challenges = t.challenges;
        let contradictions = t.contradictions;

        if (params.action === 'RESOLVE_CHALLENGE' && params.targetId) {
          const exactTargetId = params.targetId;
          const matchedChallenge = challenges.find((ch) => ch.id === exactTargetId);

          challenges = challenges.map((ch) =>
            ch.id === exactTargetId || ch.id === `CH-${exactTargetId}`
              ? {
                  ...ch,
                  status: 'DISMISSED_BY_REVIEWER' as const,
                  resolvedAt: new Date().toISOString(),
                  resolutionNote: `Resolved by ${actor.displayName}: ${params.comment}`,
                }
              : ch
          );

          // Exact ID match only (no fragile substring match): match ct.id directly or its linked CH-<ct.id> challenge
          contradictions = contradictions.map((ct) => {
            const directMatch = ct.id === exactTargetId;
            const linkedChallengeMatch = Boolean(
              matchedChallenge &&
                matchedChallenge.category === 'CONFLICTING_EVIDENCE' &&
                (matchedChallenge.id === `CH-${ct.id}` ||
                  (matchedChallenge.requirementId === ct.requirementId &&
                    matchedChallenge.evidenceReferenceId &&
                    matchedChallenge.evidenceReferenceId === ct.evidenceId))
            );
            return directMatch || linkedChallengeMatch
              ? {
                  ...ct,
                  status: 'RESOLVED_BY_REVIEWER' as const,
                  resolutionNote: `${actor.displayName}: ${params.comment}`,
                }
              : ct;
          });
        } else if (params.action === 'MAINTAIN_CHALLENGE' && params.targetId) {
          challenges = challenges.map((ch) =>
            ch.id === params.targetId ? { ...ch, status: 'ESCALATED' as const } : ch
          );
          contradictions = contradictions.map((ct) =>
            ct.id === params.targetId || `CH-${ct.id}` === params.targetId
              ? { ...ct, status: 'ESCALATED_TO_REVIEWER' as const }
              : ct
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

      const updatedDossiers = current.dossiers.map((d) =>
        d.taskId === params.taskId
          ? {
              ...d,
              workflowStatus: updatedTask?.workflowStatus ?? d.workflowStatus,
              challenges: updatedTask?.challenges ?? d.challenges,
              contradictions: updatedTask?.contradictions ?? d.contradictions,
              reviewerComments: [...d.reviewerComments, reviewEntry],
              reviewedBy: params.action === 'MARK_REVIEWED' ? actor.displayName : d.reviewedBy,
              reviewedAt: params.action === 'MARK_REVIEWED' ? new Date().toISOString() : d.reviewedAt,
            }
          : d
      );

      setState((prev) => ({ ...prev, dossiers: updatedDossiers }));

      const matchingDossier = updatedDossiers.find((d) => d.taskId === params.taskId);
      if (matchingDossier) {
        void syncDossierToFirestore(matchingDossier, current.user, updatedTask?.workerId);
      }

      logAudit(`REVIEWER_${params.action}`, `${actor.displayName}: ${params.comment}`, params.taskId);
      return { ok: true };
    },
    [mutateTask, syncDossierToFirestore, logAudit]
  );

  const saveTaskPack = useCallback(
    (pack: TaskPack): { ok: boolean; error?: string } => {
      const current = stateRef.current;
      const actor = current.user;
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
      void syncTaskPackToFirestore(pack, actor);
      logAudit('TASK_PACK_SAVED', `Saved ${pack.code} v${pack.version} (active: ${pack.active}).`);
      return { ok: true };
    },
    [syncTaskPackToFirestore, logAudit]
  );

  const resetDemoData = useCallback(() => {
    const freshTasks = createInitialTasks();
    const freshDossiers = [
      createDossierFromTask(freshTasks[0]),
      createDossierFromTask(freshTasks[1]),
    ];
    setState((prev) => {
      // Preserve any LIVE Firestore records when resetting local demo data
      const liveTasks = prev.tasks.filter((t) => t.dataOrigin === 'LIVE');
      const liveDossiers = prev.dossiers.filter((d) => d.dataOrigin === 'LIVE');
      const liveAudits = prev.auditLogs.filter((a) => a.dataOrigin === 'LIVE');
      const customLivePacks = prev.taskPacks.filter((p) => !p.isDemonstrationPack);

      return {
        ...prev,
        taskPacks: [...customLivePacks, ...INITIAL_TASK_PACKS],
        tasks: [...liveTasks, ...freshTasks],
        dossiers: [...liveDossiers, ...freshDossiers],
        auditLogs: [...liveAudits, ...INITIAL_AUDIT_LOGS],
      };
    });
  }, []);

  const value = useMemo<AppContextValue>(
    () => ({
      user: state.user,
      authReady,
      isDemoMode,
      health,
      syncError,
      clearSyncError,
      isOnline,
      offlineQueueCount,
      syncingOfflineQueue,
      refreshOfflineQueue,
      syncOfflineQueue,
      taskPacks: state.taskPacks,
      tasks: state.tasks,
      dossiers: state.dossiers,
      auditLogs: state.auditLogs,
      signInWithGoogle,
      signInWithEmail,
      registerWithEmail,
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
      syncError,
      clearSyncError,
      isOnline,
      offlineQueueCount,
      syncingOfflineQueue,
      refreshOfflineQueue,
      syncOfflineQueue,
      signInWithGoogle,
      signInWithEmail,
      registerWithEmail,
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
