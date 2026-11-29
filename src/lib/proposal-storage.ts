import { ProposalDraftSchema, type ProposalDraft } from "@/types/proposal";
import { hasSupabaseConfig } from "@/lib/supabase/config";
import { cloudClient } from "@/lib/supabase/browser-data";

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
  if (hasSupabaseConfig()) {
    const { client, user } = await cloudClient();
    const { data, error } = await client.from("bid_proposals").select("proposal_data").eq("owner_id", user.id).order("updated_at", { ascending: false });
    if (error) throw new Error("Could not load saved proposals from your account.");
    return (data ?? []).map(row => ProposalDraftSchema.safeParse(row.proposal_data)).filter(result => result.success).map(result => result.data);
  }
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
  if (hasSupabaseConfig()) {
    const { client, user } = await cloudClient();
    const [{ data: tender }, { data: company }] = await Promise.all([
      client.from("tenders").select("id").eq("id", validated.tenderId).eq("owner_id", user.id).maybeSingle(),
      client.from("companies").select("id").eq("owner_id", user.id).maybeSingle(),
    ]);
    if (!tender || !company) throw new Error("Save a tender and company profile to your account before saving a proposal.");
    const { error } = await client.from("bid_proposals").upsert({ id: validated.id, tender_id: tender.id, company_id: company.id, owner_id: user.id, proposal_title: validated.title, proposal_data: validated, status: validated.status, current_version: Math.max(1, validated.versions.at(-1)?.version ?? 1) }, { onConflict: "id" });
    if (error) throw new Error("Could not save the proposal to your account.");
    if (validated.versions.length) {
      const versions = validated.versions.map(version => ({ proposal_id: validated.id, owner_id: user.id, version_number: version.version, proposal_data: version }));
      const { error: versionError } = await client.from("proposal_versions").upsert(versions, { onConflict: "proposal_id,version_number" });
      if (versionError) throw new Error("The proposal was saved, but its version history could not be saved.");
    }
    return;
  }
  const database = await openDatabase();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(STORE, "readwrite");
    transaction.objectStore(STORE).put(validated);
    transaction.oncomplete = () => { database.close(); resolve(); };
    transaction.onerror = () => { database.close(); reject(transaction.error ?? new Error("Could not save proposal.")); };
  });
}

export async function getProposal(id: string): Promise<ProposalDraft | null> {
  if (hasSupabaseConfig()) {
    const { client, user } = await cloudClient();
    const { data, error } = await client.from("bid_proposals").select("proposal_data").eq("id", id).eq("owner_id", user.id).maybeSingle();
    if (error) throw new Error("Could not open the saved proposal from your account.");
    return data ? ProposalDraftSchema.parse(data.proposal_data) : null;
  }
  const database = await openDatabase();
  return new Promise((resolve, reject) => {
    const request = database.transaction(STORE, "readonly").objectStore(STORE).get(id);
    request.onsuccess = () => { database.close(); resolve(request.result ? ProposalDraftSchema.parse(request.result) : null); };
    request.onerror = () => { database.close(); reject(request.error ?? new Error("Could not open saved proposal.")); };
  });
}
