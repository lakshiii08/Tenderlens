import type { CompanyProfile } from "@/types/company";
import { hasSupabaseConfig } from "@/lib/supabase/config";
import { cloudClient } from "@/lib/supabase/browser-data";

const DATABASE = "tenderlens-local";
const STORE = "company-profiles";
const PROFILE_KEY = "default-company";

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE, 4);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE);
      if (!db.objectStoreNames.contains("tender-analyses")) db.createObjectStore("tender-analyses", { keyPath: "id" });
      if (!db.objectStoreNames.contains("risk-analyses")) db.createObjectStore("risk-analyses", { keyPath: "id" });
      if (!db.objectStoreNames.contains("proposals")) db.createObjectStore("proposals", { keyPath: "id" });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Could not open local profile storage."));
  });
}

export async function loadCompanyProfile(): Promise<CompanyProfile | null> {
  if (hasSupabaseConfig()) {
    const { client, user } = await cloudClient();
    const { data, error } = await client.from("companies").select("*").eq("owner_id", user.id).maybeSingle();
    if (error) throw new Error("Could not load the company profile from your account.");
    if (!data) return null;
    const capabilities = data.technical_capabilities as Record<string, unknown>;
    return {
      id: "default-company", updatedAt: data.updated_at,
      basic: { legalName: data.company_name ?? "", registrationNumber: data.registration_number ?? "", companyType: data.company_type ?? "", incorporationDate: data.incorporation_date ?? "", gstin: data.gstin ?? "", pan: data.pan ?? "", registeredAddress: data.registered_address ?? "", industry: (data.technical_capabilities as Record<string,string>)?.industry ?? "" },
      financial: data.financial_information as CompanyProfile["financial"], experience: data.experience_information as CompanyProfile["experience"],
      certifications: data.certifications as CompanyProfile["certifications"],
      capabilities: capabilities as CompanyProfile["capabilities"], documents: (capabilities.documents as CompanyProfile["documents"]) ?? [],
    };
  }
  const database = await openDatabase();
  return new Promise((resolve, reject) => {
    const request = database.transaction(STORE, "readonly").objectStore(STORE).get(PROFILE_KEY);
    request.onsuccess = () => { database.close(); resolve((request.result as CompanyProfile | undefined) ?? null); };
    request.onerror = () => { database.close(); reject(request.error ?? new Error("Could not load the company profile.")); };
  });
}

export async function saveCompanyProfile(profile: CompanyProfile): Promise<void> {
  if (hasSupabaseConfig()) {
    const { client, user } = await cloudClient();
    const capabilities = { ...profile.capabilities, industry: profile.basic.industry, documents: profile.documents };
    const { error } = await client.from("companies").upsert({ owner_id: user.id, company_name: profile.basic.legalName, registration_number: profile.basic.registrationNumber || null, gstin: profile.basic.gstin || null, pan: profile.basic.pan || null, company_type: profile.basic.companyType || null, incorporation_date: profile.basic.incorporationDate || null, registered_address: profile.basic.registeredAddress || null, financial_information: profile.financial, experience_information: profile.experience, certifications: profile.certifications, technical_capabilities: capabilities }, { onConflict: "owner_id" });
    if (error) throw new Error("Could not save the company profile to your account.");
    return;
  }
  const database = await openDatabase();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(STORE, "readwrite");
    transaction.objectStore(STORE).put(profile, PROFILE_KEY);
    transaction.oncomplete = () => { database.close(); resolve(); };
    transaction.onerror = () => { database.close(); reject(transaction.error ?? new Error("Could not save the company profile.")); };
    transaction.onabort = () => { database.close(); reject(transaction.error ?? new Error("Saving the company profile was cancelled.")); };
  });
}
