import "fake-indexeddb/auto";
import assert from "node:assert/strict";
import { calculateProposalPricing, parsePricingInput } from "@/lib/proposal-pricing";
import { appendProposalVersion, restoreProposalVersion } from "@/lib/proposal-draft";
import { getProposal, listProposals, saveProposal } from "@/lib/proposal-storage";
import type { ProposalDraft, ProposalPricingItem } from "@/types/proposal";

const pricing: ProposalPricingItem[] = [
  { id: "priced", description: "Manual quote", quantity: 3, unit: "items", unitPrice: 100.1, taxPercent: 10, sourcePageNumber: null, sourceQuote: null },
  { id: "unpriced", description: "Unpriced work", quantity: null, unit: "", unitPrice: null, taxPercent: null, sourcePageNumber: null, sourceQuote: null },
];
async function main() {
const totals = calculateProposalPricing(pricing);
assert.deepEqual(totals, { subtotalCents: 30030, taxCents: 3003, grandTotalCents: 33033 });
assert.equal(parsePricingInput("", "unitPrice"), null);
assert.equal(parsePricingInput("-1", "quantity"), null);
assert.equal(parsePricingInput("101", "taxPercent"), null);

const timestamp = new Date().toISOString();
const initial: ProposalDraft = {
  id: "proposal-test", tenderId: "tender-test", tenderName: "Sample tender", tenderReference: null,
  companyId: "company-test", companyName: "Sample company", proposalType: "FINANCIAL", title: "Draft proposal",
  status: "DRAFT", qualificationWarning: true,
  sections: [{ id: "section-1", key: "financial.costs", title: "Costs", blocks: [{ id: "block-1", content: "[REQUIRES INPUT]", contentType: "REQUIRES_INPUT", citations: [] }], lastGeneratedAt: timestamp }],
  pricingItems: pricing, complianceMatrix: [], eligibilitySummary: null, riskSummary: null,
  createdAt: timestamp, updatedAt: timestamp, approvedAt: null, versions: [],
};
const first = appendProposalVersion(initial, "Initial draft");
await saveProposal(first);
const reopened = await getProposal(first.id);
assert.equal(reopened?.pricingItems[1].unitPrice, null, "Unentered price remains blank after reopen");
assert.equal((await listProposals()).length, 1);

const edited: ProposalDraft = { ...first, title: "Edited proposal" };
const second = appendProposalVersion(edited, "Manual edit");
await saveProposal(second);
const restored = restoreProposalVersion(second, second.versions[0]);
await saveProposal(restored);
assert.equal((await getProposal(first.id))?.title, "Draft proposal", "Version restoration reopens with prior content");
assert.equal((await getProposal(first.id))?.versions.at(-1)?.note, "Restored version 1");
console.log("Proposal scenarios passed: manual pricing, blank prices, draft persistence, reopen, version restore.");
}

void main().catch(error => { console.error(error); process.exitCode = 1; });
