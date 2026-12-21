// Recordings saved on this phone or laptop, in the browser's own database (IndexedDB).
// Plan 1.3a. The server never keeps audio; this is where playback comes from.
//
// Plain IndexedDB, no library: two object stores and a handful of calls.

import type { Take } from "@/lib/recorder/take";

const DB_NAME = "mic-drop";
const DB_VERSION = 1;
const RECORDINGS = "recordings"; // key: recording_id → SavedRecording
const META = "meta"; // key: name → value (device id)

// "Save recordings on this device" (on by default), switched on Profile (#61). It's per device,
// so it lives in this browser's localStorage, not on the server.
const SAVE_KEY = "micdrop.saveOnDevice";

export function saveOnDevice(): boolean {
  try {
    return localStorage.getItem(SAVE_KEY) !== "off";
  } catch {
    return true; // no localStorage (server render, some private modes): the default
  }
}

export function setSaveOnDevice(on: boolean): void {
  try {
    if (on) localStorage.removeItem(SAVE_KEY);
    else localStorage.setItem(SAVE_KEY, "off");
  } catch {
    // Can't remember the choice here; saving stays on.
  }
}

export type SavedKind = "baseline" | "daily" | "performance" | "exercise" | "emotion";

export type SavedRecording = {
  id: string; // recording_id, the same id as the `recordings` row
  blob: Blob;
  mimeType: string;
  durationS: number;
  promptId: string | null;
  recordedAt: string;
  savedAt: string;
  // What the take is, so "Send it again" sends it as the same thing. Exercise (#43) and Emotion
  // range (#70) takes are kept, but aren't Stage's last take. Missing on takes saved before this.
  kind?: SavedKind;
};

/** What the Scorecard gets back: the audio, or a clear "not on this device". */
export type Lookup =
  | { status: "here"; recording: SavedRecording }
  | { status: "not-here" } // recorded on another device, cleared by the browser, or deleted
  | { status: "unavailable" }; // this browser has no usable IndexedDB (e.g. some private modes)

export type Device = { id: string; label: string };

let dbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("IndexedDB is not available"));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(RECORDINGS)) {
        db.createObjectStore(RECORDINGS, { keyPath: "id" }).createIndex("savedAt", "savedAt");
      }
      if (!db.objectStoreNames.contains(META)) db.createObjectStore(META);
    };
    req.onsuccess = () => {
      const db = req.result;
      // Another tab upgrading the schema: let it, and reopen next time.
      db.onversionchange = () => {
        db.close();
        dbPromise = null;
      };
      resolve(db);
    };
    req.onerror = () => reject(req.error);
    req.onblocked = () => reject(new Error("IndexedDB open blocked"));
  });
  dbPromise.catch(() => {
    dbPromise = null;
  });
  return dbPromise;
}

/** Run one request in its own transaction and wait for the transaction to commit. */
async function run<T>(
  store: string,
  mode: IDBTransactionMode,
  fn: (s: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const db = await openDb();
  return new Promise<T>((resolve, reject) => {
    const tx = db.transaction(store, mode);
    const req = fn(tx.objectStore(store));
    tx.oncomplete = () => resolve(req.result);
    tx.onerror = () => reject(tx.error ?? req.error);
    tx.onabort = () => reject(tx.error ?? new Error("IndexedDB transaction aborted"));
  });
}

/**
 * Ask the browser to treat our data as something to keep, not cache it may clear when space
 * runs low. Browsers may say no (Chrome decides on engagement; Safari mostly ignores it), so
 * this is a request, not a guarantee. Asked once per page load.
 */
let persistAsked: Promise<boolean> | null = null;
export function requestPersistence(): Promise<boolean> {
  if (!persistAsked) {
    persistAsked = (async () => {
      try {
        if (!navigator.storage?.persist) return false;
        if (await navigator.storage.persisted?.()) return true;
        return await navigator.storage.persist();
      } catch {
        return false;
      }
    })();
  }
  return persistAsked;
}

/** Save a take under its recording_id. Throws if this browser can't store it. */
export async function saveRecording(take: Take, kind: SavedKind): Promise<SavedRecording> {
  const rec: SavedRecording = {
    id: take.id,
    blob: take.blob,
    mimeType: take.mimeType,
    durationS: take.durationS,
    promptId: take.promptId,
    recordedAt: take.recordedAt,
    savedAt: new Date().toISOString(),
    kind,
  };
  await run(RECORDINGS, "readwrite", (s) => s.put(rec));
  void requestPersistence();
  return rec;
}

export async function getRecording(id: string): Promise<Lookup> {
  try {
    const rec = await run<SavedRecording | undefined>(RECORDINGS, "readonly", (s) => s.get(id));
    return rec ? { status: "here", recording: rec } : { status: "not-here" };
  } catch {
    return { status: "unavailable" };
  }
}

/** The most recently saved take on this device, skipping exercise and Emotion range takes. */
export async function getLatestRecording(): Promise<SavedRecording | null> {
  try {
    const db = await openDb();
    return await new Promise<SavedRecording | null>((resolve, reject) => {
      const tx = db.transaction(RECORDINGS, "readonly");
      const req = tx.objectStore(RECORDINGS).index("savedAt").openCursor(null, "prev");
      let found: SavedRecording | null = null;
      req.onsuccess = () => {
        const cursor = req.result;
        if (!cursor) return;
        const rec = cursor.value as SavedRecording;
        if (rec.kind === "exercise" || rec.kind === "emotion") cursor.continue();
        else found = rec;
      };
      tx.oncomplete = () => resolve(found);
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    return null;
  }
}

export async function deleteRecording(id: string): Promise<void> {
  try {
    await run(RECORDINGS, "readwrite", (s) => s.delete(id));
  } catch {
    // Nothing saved, or no IndexedDB: nothing to delete.
  }
}

/** A short name for this device, shown as "Audio saved on your iPhone". */
export function deviceLabel(ua: string = typeof navigator === "undefined" ? "" : navigator.userAgent): string {
  if (/iPhone/.test(ua)) return "iPhone";
  if (/iPad/.test(ua) || (/Macintosh/.test(ua) && typeof navigator !== "undefined" && navigator.maxTouchPoints > 1))
    return "iPad";
  if (/Android/.test(ua)) return /Mobile/.test(ua) ? "Android phone" : "Android tablet";
  if (/Macintosh|Mac OS X/.test(ua)) return "Mac";
  if (/Windows/.test(ua)) return "Windows PC";
  if (/CrOS/.test(ua)) return "Chromebook";
  if (/Linux/.test(ua)) return "Linux computer";
  return "this device";
}

/**
 * This browser install's id: random, made once and kept in IndexedDB. It goes into
 * recordings.saved_device_id (#5 writes the row) so other devices know where the audio is.
 * Returns null if this browser can't store anything.
 */
let devicePromise: Promise<Device | null> | null = null;
export function getDevice(): Promise<Device | null> {
  if (!devicePromise) {
    devicePromise = (async () => {
      try {
        let id = await run<string | undefined>(META, "readonly", (s) => s.get("deviceId"));
        if (!id) {
          id = crypto.randomUUID();
          // add(), not put(): if another tab won the race, keep its id.
          await run(META, "readwrite", (s) => s.add(id, "deviceId")).catch(() => {});
          id = (await run<string | undefined>(META, "readonly", (s) => s.get("deviceId"))) ?? id;
        }
        return { id, label: deviceLabel() };
      } catch {
        return null;
      }
    })();
    devicePromise.then((d) => {
      if (!d) devicePromise = null;
    });
  }
  return devicePromise;
}

/** What Profile shows for this device's recordings: how many, and how much space they take. */
export type DeviceUsage = { count: number; bytes: number } | null; // null: no IndexedDB here

async function allRecordings(): Promise<SavedRecording[]> {
  return run<SavedRecording[]>(RECORDINGS, "readonly", (s) => s.getAll());
}

export async function deviceUsage(): Promise<DeviceUsage> {
  try {
    const all = await allRecordings();
    return { count: all.length, bytes: all.reduce((n, r) => n + (r.blob?.size ?? 0), 0) };
  } catch {
    return null;
  }
}

/**
 * Delete recordings saved more than `days` days ago, or all of them with no `days`. Only the
 * audio on this device goes: scores and transcripts stay on the server. Returns how many went.
 */
export async function deleteRecordings(days?: number): Promise<number> {
  const all = await allRecordings();
  const cutoff = days == null ? null : Date.now() - days * 24 * 60 * 60 * 1000;
  const doomed = all.filter((r) => cutoff == null || Date.parse(r.recordedAt || r.savedAt) < cutoff);
  for (const r of doomed) await run(RECORDINGS, "readwrite", (s) => s.delete(r.id));
  return doomed.length;
}
