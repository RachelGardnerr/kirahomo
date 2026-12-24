import type { CustomAudioMeta, CustomVoiceSlot } from '../types/mihomo';

// 使用 IndexedDB 持久化用户上传的自定义声音文件（支持 mp3/wav/ogg/m4a 等大文件，不受 localStorage 5MB 限制）

const DB_NAME = 'kirahomo_custom_voices_v1';
const STORE_NAME = 'audio_slots';
const DB_VERSION = 1;

interface StoredAudioRecord extends CustomAudioMeta {
  blob: Blob;
}

const objectUrlCache = new Map<CustomVoiceSlot, string>();
let dbPromise: Promise<IDBDatabase> | null = null;

function openAudioDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('当前环境不支持 IndexedDB'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'slot' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => {
      dbPromise = null;
      reject(req.error || new Error('打开音频数据库失败'));
    };
  });
  return dbPromise;
}

function setCachedUrl(slot: CustomVoiceSlot, blob: Blob): string {
  const prev = objectUrlCache.get(slot);
  if (prev) {
    try {
      URL.revokeObjectURL(prev);
    } catch {
      // ignore
    }
  }
  const url = URL.createObjectURL(blob);
  objectUrlCache.set(slot, url);
  return url;
}

export async function saveCustomAudioFile(
  slot: CustomVoiceSlot,
  file: File
): Promise<CustomAudioMeta> {
  const db = await openAudioDb();
  const record: StoredAudioRecord = {
    slot,
    name: file.name || `${slot}.audio`,
    size: file.size,
    mimeType: file.type || 'audio/mpeg',
    updatedAt: new Date().toISOString(),
    blob: file,
  };

  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('保存自定义声音文件失败'));
  });

  setCachedUrl(slot, file);
  return {
    slot: record.slot,
    name: record.name,
    size: record.size,
    mimeType: record.mimeType,
    updatedAt: record.updatedAt,
  };
}

export async function getCustomAudioUrl(slot: CustomVoiceSlot): Promise<string | null> {
  const cached = objectUrlCache.get(slot);
  if (cached) return cached;

  try {
    const db = await openAudioDb();
    const rec = await new Promise<StoredAudioRecord | undefined>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(slot);
      req.onsuccess = () => resolve(req.result as StoredAudioRecord | undefined);
      req.onerror = () => reject(req.error);
    });
    if (!rec?.blob) return null;
    return setCachedUrl(slot, rec.blob);
  } catch {
    return null;
  }
}

export async function listCustomAudioMeta(): Promise<Partial<Record<CustomVoiceSlot, CustomAudioMeta>>> {
  try {
    const db = await openAudioDb();
    const records = await new Promise<StoredAudioRecord[]>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => resolve((req.result as StoredAudioRecord[]) || []);
      req.onerror = () => reject(req.error);
    });

    const out: Partial<Record<CustomVoiceSlot, CustomAudioMeta>> = {};
    for (const r of records) {
      if (r.blob && !objectUrlCache.has(r.slot)) {
        setCachedUrl(r.slot, r.blob);
      }
      out[r.slot] = {
        slot: r.slot,
        name: r.name,
        size: r.size,
        mimeType: r.mimeType,
        updatedAt: r.updatedAt,
      };
    }
    return out;
  } catch {
    return {};
  }
}

export async function deleteCustomAudioFile(slot: CustomVoiceSlot): Promise<void> {
  const prev = objectUrlCache.get(slot);
  if (prev) {
    try {
      URL.revokeObjectURL(prev);
    } catch {
      // ignore
    }
    objectUrlCache.delete(slot);
  }

  try {
    const db = await openAudioDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(slot);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // ignore
  }
}

export async function clearAllCustomAudioFiles(): Promise<void> {
  for (const url of objectUrlCache.values()) {
    try {
      URL.revokeObjectURL(url);
    } catch {
      // ignore
    }
  }
  objectUrlCache.clear();

  try {
    const db = await openAudioDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // ignore
  }
}
