import type { CompanyProfile } from "@/types/company";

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
  const database = await openDatabase();
  return new Promise((resolve, reject) => {
    const request = database.transaction(STORE, "readonly").objectStore(STORE).get(PROFILE_KEY);
    request.onsuccess = () => { database.close(); resolve((request.result as CompanyProfile | undefined) ?? null); };
    request.onerror = () => { database.close(); reject(request.error ?? new Error("Could not load the company profile.")); };
  });
}

export async function saveCompanyProfile(profile: CompanyProfile): Promise<void> {
  const database = await openDatabase();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(STORE, "readwrite");
    transaction.objectStore(STORE).put(profile, PROFILE_KEY);
    transaction.oncomplete = () => { database.close(); resolve(); };
    transaction.onerror = () => { database.close(); reject(transaction.error ?? new Error("Could not save the company profile.")); };
    transaction.onabort = () => { database.close(); reject(transaction.error ?? new Error("Saving the company profile was cancelled.")); };
  });
}
