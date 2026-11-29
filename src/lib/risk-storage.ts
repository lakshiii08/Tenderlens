import type { RiskAnalysisResult } from "@/types/risk-analysis";
import { hasSupabaseConfig } from "@/lib/supabase/config";
import { cloudClient } from "@/lib/supabase/browser-data";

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
  if (hasSupabaseConfig()) {
    const { client, user } = await cloudClient();
    const { error } = await client.from("risk_assessments").upsert({ id: saved.id, tender_id: saved.tenderId, owner_id: user.id, risk_data: saved.report, overall_risk_score: saved.report.scores.overall }, { onConflict: "id" });
    if (error) throw new Error("Could not save the risk assessment to your account.");
    return;
  }
  const database = await openDatabase();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(STORE, "readwrite");
    transaction.objectStore(STORE).put(saved);
    transaction.oncomplete = () => { database.close(); resolve(); };
    transaction.onerror = () => { database.close(); reject(transaction.error ?? new Error("Could not save risk analysis.")); };
  });
}

export async function listRiskAnalyses(): Promise<SavedRiskAnalysis[]> {
  if (hasSupabaseConfig()) {
    const { client, user } = await cloudClient();
    const { data, error } = await client.from("risk_assessments").select("id, tender_id, risk_data, created_at").eq("owner_id", user.id).order("created_at", { ascending: false });
    if (error) throw new Error("Could not read risk assessments from your account.");
    return (data ?? []).map(row => ({ id: row.id, tenderId: row.tender_id, report: row.risk_data as RiskAnalysisResult })).sort((a, b) => b.report.generatedAt.localeCompare(a.report.generatedAt));
  }
  const database = await openDatabase();
  return new Promise((resolve, reject) => {
    const request = database.transaction(STORE, "readonly").objectStore(STORE).getAll();
    request.onsuccess = () => { database.close(); resolve((request.result as SavedRiskAnalysis[]).sort((a, b) => b.report.generatedAt.localeCompare(a.report.generatedAt))); };
    request.onerror = () => { database.close(); reject(request.error ?? new Error("Could not read saved risk analyses.")); };
  });
}
