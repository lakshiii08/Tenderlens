import assert from "node:assert/strict";
import { buildRiskAnalysisResult, validateRiskSources } from "../src/lib/risk-scoring.ts";

const tender = { generalInformation: { tenderTitle: { value: "Water Automation Tender" }, tenderReferenceNumber: { value: "WAT-2026-4" } } };
const makeFinding = ({ category, severity, likelihood, page = 1, title, quote, confidence = "HIGH", basis = "FACT" }) => ({
  title, description: `${title} identified in tender language.`, category, severity, likelihood,
  potentialBusinessImpact: "May increase cost, delay delivery, or expose the bidder to contract remedies.",
  recommendedMitigation: "Quantify exposure and confirm the clause with the bid and legal teams before submission.",
  sourcePageNumber: page, relevantClause: null, supportingQuotation: quote, confidence, basis,
});
const report = (findings, options = {}) => buildRiskAnalysisResult({
  tenderId: "scenario-tender", analysis: tender, model: "fixture-model", findings,
  summaries: findings.length ? ["Source-backed risk scenario."] : [], totalPages: options.totalPages ?? 1,
  analyzedPages: options.analyzedPages ?? [1], analyzedChunks: 1,
});

const highEmdQuote = "Earnest money deposit of INR 15,000,000 shall be furnished with the bid.";
const highEmd = report([makeFinding({ category: "FINANCIAL", severity: "HIGH", likelihood: "HIGH", title: "High EMD exposure", quote: highEmdQuote })]);
assert.equal(highEmd.scores.financial, 75);
assert.equal(highEmd.findings[0].priority, "IMMEDIATE");
console.log("PASS high EMD exposure and financial score");

const penaltyQuote = "Liquidated damages shall be 1% of contract value per week, capped at 20%.";
const penalty = report([makeFinding({ category: "LEGAL_CONTRACTUAL", severity: "CRITICAL", likelihood: "HIGH", title: "Severe liquidated damages", quote: penaltyQuote })]);
assert.equal(penalty.scores.legal, 100);
assert.equal(penalty.severityDistribution.critical, 1);
console.log("PASS severe contractual penalty");

const delayedPaymentQuote = "Payment will be released within 120 days after invoice approval.";
const delayedPayment = report([makeFinding({ category: "FINANCIAL", severity: "HIGH", likelihood: "MEDIUM", title: "Delayed payment terms", quote: delayedPaymentQuote })]);
assert.equal(delayedPayment.scores.financial, 50);
console.log("PASS delayed payment terms");

const deadlineQuote = "The entire system must be commissioned within 14 days from the work order.";
const deadline = report([makeFinding({ category: "OPERATIONAL", severity: "HIGH", likelihood: "HIGH", title: "Strict delivery timeline", quote: deadlineQuote })]);
assert.equal(deadline.scores.operational, 75);
console.log("PASS strict delivery requirement");

const missingInfo = report([makeFinding({ category: "FINANCIAL", severity: "MEDIUM", likelihood: "LOW", title: "Payment timing unclear", quote: "Payment will be made after approval.", confidence: "LOW", basis: "INTERPRETATION" })], { totalPages: 2, analyzedPages: [1] });
assert.equal(missingInfo.coverage.complete, false);
assert.ok(missingInfo.coverage.warning);
assert.equal(missingInfo.findings[0].requiresReview, true);
console.log("PASS incomplete tender information is warned and reviewed");

const noMajorRisks = report([]);
assert.equal(noMajorRisks.findings.length, 0);
assert.equal(noMajorRisks.scores.overall, 0);
assert.match(noMajorRisks.summary, /does not guarantee/i);
console.log("PASS no-major-risk result carries a limitation");

validateRiskSources([makeFinding({ category: "FINANCIAL", severity: "HIGH", likelihood: "HIGH", title: "High EMD exposure", quote: highEmdQuote })], [{ pageNumber: 1, text: `Tender Clause 4.2. ${highEmdQuote}` }]);
assert.throws(() => validateRiskSources([makeFinding({ category: "FINANCIAL", severity: "HIGH", likelihood: "HIGH", title: "Unsupported claim", quote: "EMD shall be INR 50,000." })], [{ pageNumber: 1, text: highEmdQuote }]));
console.log("PASS quotations are checked against original page text");
