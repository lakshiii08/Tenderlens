import { ProposalDraftSchema, type ProposalDraft } from "@/types/proposal";

const DATABASE = "tenderlens-local";
const STORE = "proposals";

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE, 4);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains("company-profiles")) db.createObjectStore("company-profiles");
      if (!db.objectStoreNames.contains("tender-analyses")) db.createObjectStore("tender-analyses", { keyPath: "id" });
      if (!db.objectStoreNames.contains("risk-analyses")) db.createObjectStore("risk-analyses", { keyPath: "id" });
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: "id" });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Could not open local proposal storage."));
  });
}

export async function listProposals(): Promise<ProposalDraft[]> {
  const database = await openDatabase();
  return new Promise((resolve, reject) => {
    const request = database.transaction(STORE, "readonly").objectStore(STORE).getAll();
    request.onsuccess = () => {
      database.close();
      const drafts = (request.result as unknown[]).map(item => ProposalDraftSchema.safeParse(item)).filter(result => result.success).map(result => result.data);
      resolve(drafts.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)));
    };
    request.onerror = () => { database.close(); reject(request.error ?? new Error("Could not load saved proposals.")); };
  });
}

export async function saveProposal(proposal: ProposalDraft): Promise<void> {
  const validated = ProposalDraftSchema.parse(proposal);
  const database = await openDatabase();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(STORE, "readwrite");
    transaction.objectStore(STORE).put(validated);
    transaction.oncomplete = () => { database.close(); resolve(); };
    transaction.onerror = () => { database.close(); reject(transaction.error ?? new Error("Could not save proposal.")); };
  });
}

export async function getProposal(id: string): Promise<ProposalDraft | null> {
  const database = await openDatabase();
  return new Promise((resolve, reject) => {
    const request = database.transaction(STORE, "readonly").objectStore(STORE).get(id);
    request.onsuccess = () => { database.close(); resolve(request.result ? ProposalDraftSchema.parse(request.result) : null); };
    request.onerror = () => { database.close(); reject(request.error ?? new Error("Could not open saved proposal.")); };
  });
}
