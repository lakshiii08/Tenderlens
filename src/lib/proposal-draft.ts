import type { ProposalDraft, ProposalVersion } from "@/types/proposal";

export function proposalSnapshot(draft: ProposalDraft): ProposalVersion["snapshot"] {
  return { title: draft.title, sections: draft.sections, pricingItems: draft.pricingItems, complianceMatrix: draft.complianceMatrix };
}

export function appendProposalVersion(draft: ProposalDraft, note: string): ProposalDraft {
  const previous = draft.versions.at(-1);
  const current = proposalSnapshot(draft);
  if (previous && JSON.stringify(previous.snapshot) === JSON.stringify(current) && note === "Manual save") return draft;
  return { ...draft, versions: [...draft.versions, { version: (previous?.version ?? 0) + 1, createdAt: new Date().toISOString(), note, snapshot: current }] };
}

export function restoreProposalVersion(draft: ProposalDraft, version: ProposalVersion): ProposalDraft {
  const restored = { ...draft, ...version.snapshot, updatedAt: new Date().toISOString() };
  return appendProposalVersion(restored, `Restored version ${version.version}`);
}
