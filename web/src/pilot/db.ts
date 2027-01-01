// Anonymous study records in IndexedDB. Nothing else is stored and nothing leaves the browser.
import type { Row } from "./protocol";

export interface Trial {
  projectId: string;
  startedAt: number;
  /** An end time, not seconds left, so a refresh cannot reset the clock. */
  deadline: number;
  draft: string[];
  /** Last saved cut: used if the engine cannot be reached, and by the pacing raters once finished. */
  lastHead: { revision: string; clipIds: string[]; prioritiesKept: number; urls: string[] };
  proposal: { incoming: string; outgoing: string } | null;
  predicted: string[] | null;
  actual: string[] | null;
  row: Row | null;
  /** Neutral code the pacing raters see instead of a session or condition. */
  code: string | null;
}

export interface Session { id: string; trials: Trial[]; observation: string | null; done: boolean }

export interface Store {
  all: () => Promise<Session[]>;
  /** Fails if the ID already has a record. */
  add: (session: Session) => Promise<void>;
  put: (session: Session) => Promise<void>;
  remove: (id: string) => Promise<void>;
  clear: () => Promise<void>;
}

function tx<T>(mode: IDBTransactionMode, use: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open("missing-cut-pilot", 1);
    open.onupgradeneeded = () => { open.result.createObjectStore("sessions", { keyPath: "id" }); };
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      const t = db.transaction("sessions", mode);
      const request = use(t.objectStore("sessions"));
      t.oncomplete = () => { db.close(); resolve(request.result); };
      t.onabort = () => { db.close(); reject(request.error ?? t.error); };
    };
  });
}

export const idbStore: Store = {
  all: () => tx<Session[]>("readonly", (s) => s.getAll()),
  add: async (session) => { await tx("readwrite", (s) => s.add(session)); },
  put: async (session) => { await tx("readwrite", (s) => s.put(session)); },
  remove: async (id) => { await tx("readwrite", (s) => s.delete(id)); },
  clear: async () => { await tx("readwrite", (s) => s.clear()); },
};
