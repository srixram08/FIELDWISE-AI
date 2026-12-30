export interface QueuedEvidencePayload {
  evidenceId: string;
  filename: string;
  mimeType: string;
  fileSizeBytes: number;
  base64Data: string;
  dataUrl: string;
  requirementTitle: string;
  requirementDescription: string;
  replaceId?: string;
  precheckNote?: string;
  contentSha256?: string;
}

export interface QueuedVoicePayload {
  voiceId: string;
  language: string;
  rawTranscript: string;
  requirementTitle: string;
  requirementDescription: string;
}

export interface OfflineCaptureEntry {
  id: string;
  taskId: string;
  requirementId: string;
  kind: 'evidence' | 'voice';
  createdAt: string;
  payload: QueuedEvidencePayload | QueuedVoicePayload;
}

const DB_NAME = 'fieldwise_offline_queue_v1';
const DB_VERSION = 1;
const STORE_NAME = 'pending_captures';

function openQueueDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !('indexedDB' in window) || !window.indexedDB) {
      reject(new Error('IndexedDB is unavailable in this browser context.'));
      return;
    }
    const req = window.indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        const store = db.createObjectStore(STORE_NAME, { keyPath: 'id' });
        store.createIndex('taskId', 'taskId', { unique: false });
        store.createIndex('createdAt', 'createdAt', { unique: false });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Could not open offline capture queue.'));
  });
}

export async function enqueueCapture(entry: OfflineCaptureEntry): Promise<boolean> {
  try {
    const db = await openQueueDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(entry);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error || new Error('Failed to store offline capture.'));
    });
    db.close();
    return true;
  } catch {
    return false;
  }
}

export async function listQueuedCaptures(): Promise<OfflineCaptureEntry[]> {
  try {
    const db = await openQueueDb();
    const rows = await new Promise<OfflineCaptureEntry[]>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => resolve((req.result as OfflineCaptureEntry[]) || []);
      req.onerror = () => reject(req.error || new Error('Failed to read offline queue.'));
    });
    db.close();
    return rows.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  } catch {
    return [];
  }
}

export async function removeQueuedCapture(id: string): Promise<void> {
  try {
    const db = await openQueueDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error || new Error('Failed to remove queued capture.'));
    });
    db.close();
  } catch {
    // Ignore storage cleanup errors in restricted browsing modes
  }
}

export async function countQueuedCaptures(): Promise<number> {
  const rows = await listQueuedCaptures();
  return rows.length;
}
