import type { RiskAnalysisResult } from "@/types/risk-analysis";

const DATABASE = "tenderlens-local";
const STORE = "risk-analyses";

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE, 4);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains("company-profiles")) db.createObjectStore("company-profiles");
      if (!db.objectStoreNames.contains("tender-analyses")) db.createObjectStore("tender-analyses", { keyPath: "id" });
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: "id" });
      if (!db.objectStoreNames.contains("proposals")) db.createObjectStore("proposals", { keyPath: "id" });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Could not open risk analysis storage."));
  });
}

export interface SavedRiskAnalysis { id: string; tenderId: string; report: RiskAnalysisResult }

export async function saveRiskAnalysis(saved: SavedRiskAnalysis): Promise<void> {
  const database = await openDatabase();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(STORE, "readwrite");
    transaction.objectStore(STORE).put(saved);
    transaction.oncomplete = () => { database.close(); resolve(); };
    transaction.onerror = () => { database.close(); reject(transaction.error ?? new Error("Could not save risk analysis.")); };
  });
}

export async function listRiskAnalyses(): Promise<SavedRiskAnalysis[]> {
  const database = await openDatabase();
  return new Promise((resolve, reject) => {
    const request = database.transaction(STORE, "readonly").objectStore(STORE).getAll();
    request.onsuccess = () => { database.close(); resolve((request.result as SavedRiskAnalysis[]).sort((a, b) => b.report.generatedAt.localeCompare(a.report.generatedAt))); };
    request.onerror = () => { database.close(); reject(request.error ?? new Error("Could not read saved risk analyses.")); };
  });
}
