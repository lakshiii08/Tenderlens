import type { SavedTenderAnalysis } from "@/types/saved-tender";

const DATABASE = "tenderlens-local";
const STORE = "tender-analyses";

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE, 4);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains("company-profiles")) db.createObjectStore("company-profiles");
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: "id" });
      if (!db.objectStoreNames.contains("risk-analyses")) db.createObjectStore("risk-analyses", { keyPath: "id" });
      if (!db.objectStoreNames.contains("proposals")) db.createObjectStore("proposals", { keyPath: "id" });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Could not open tender analysis storage."));
  });
}

export async function saveTenderAnalysis(tender: SavedTenderAnalysis): Promise<void> {
  const database = await openDatabase();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(STORE, "readwrite");
    transaction.objectStore(STORE).put(tender);
    transaction.oncomplete = () => { database.close(); resolve(); };
    transaction.onerror = () => { database.close(); reject(transaction.error ?? new Error("Could not save tender analysis.")); };
  });
}

export async function listTenderAnalyses(): Promise<SavedTenderAnalysis[]> {
  const database = await openDatabase();
  return new Promise((resolve, reject) => {
    const request = database.transaction(STORE, "readonly").objectStore(STORE).getAll();
    request.onsuccess = () => { database.close(); resolve((request.result as SavedTenderAnalysis[]).sort((a, b) => b.analyzedAt.localeCompare(a.analyzedAt))); };
    request.onerror = () => { database.close(); reject(request.error ?? new Error("Could not load analyzed tenders.")); };
  });
}
