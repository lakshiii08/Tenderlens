import type { SavedTenderAnalysis } from "@/types/saved-tender";
import { hasSupabaseConfig } from "@/lib/supabase/config";
import { cloudClient } from "@/lib/supabase/browser-data";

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
  if (hasSupabaseConfig()) {
    const { client } = await cloudClient();
    const { error } = await client.rpc("save_tender_analysis", { p_tender_id: tender.id, p_analysis_id: crypto.randomUUID(), p_title: tender.title, p_tender_reference: tender.reference, p_organization: tender.analysis.generalInformation.issuingOrganization.value, p_document_path: tender.documentPath ?? null, p_extracted_text: JSON.stringify(tender.pages ?? []), p_page_count: tender.pages?.length ?? 0, p_analysis_data: tender, p_model_information: { analyzedAt: tender.analyzedAt } });
    if (error) throw new Error("Could not save the tender and its analysis to your account.");
    return;
  }
  const database = await openDatabase();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(STORE, "readwrite");
    transaction.objectStore(STORE).put(tender);
    transaction.oncomplete = () => { database.close(); resolve(); };
    transaction.onerror = () => { database.close(); reject(transaction.error ?? new Error("Could not save tender analysis.")); };
  });
}

export async function listTenderAnalyses(): Promise<SavedTenderAnalysis[]> {
  if (hasSupabaseConfig()) {
    const { client, user } = await cloudClient();
    const { data, error } = await client.from("tender_analyses").select("analysis_data, created_at").eq("owner_id", user.id).order("created_at", { ascending: false });
    if (error) throw new Error("Could not load analyzed tenders from your account.");
    return (data ?? []).map(row => row.analysis_data as SavedTenderAnalysis).sort((a, b) => b.analyzedAt.localeCompare(a.analyzedAt));
  }
  const database = await openDatabase();
  return new Promise((resolve, reject) => {
    const request = database.transaction(STORE, "readonly").objectStore(STORE).getAll();
    request.onsuccess = () => { database.close(); resolve((request.result as SavedTenderAnalysis[]).sort((a, b) => b.analyzedAt.localeCompare(a.analyzedAt))); };
    request.onerror = () => { database.close(); reject(request.error ?? new Error("Could not load analyzed tenders.")); };
  });
}
