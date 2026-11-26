import assert from "node:assert/strict";

const origin = process.env.TENDERLENS_TEST_ORIGIN || "http://localhost:3000";
const evidence = (value, page, quote) => ({ value, explanation: "Tender requirement extracted from source text.", sourcePageNumbers: [page], supportingQuote: quote, confidence: "high" });
const fact = value => ({ ...(value ? evidence(value, 1, value) : evidence(null, 1, null)), conflictingFindings: [], requiresReview: false });
const sourcedFact = (value, page, quote) => ({ ...evidence(value, page, quote), conflictingFindings: [], requiresReview: false });
const set = items => ({ items, notSpecified: items.length === 0 });

function tenderAnalysis() {
  const turnover = "Minimum annual turnover shall be at least INR 50,000,000 in each of the last three financial years.";
  const certification = "The bidder must hold a valid ISO 9001:2015 certification.";
  const projects = "The bidder shall have completed at least 3 similar projects.";
  const info = {
    tenderTitle: fact("Water Supply Automation Tender"), tenderReferenceNumber: fact("WSA-2026-17"), issuingOrganization: fact("City Water Board"),
    department: fact(null), location: fact(null), publicationDate: fact(null), submissionDeadline: fact(null), bidOpeningDate: fact(null),
    estimatedContractValue: fact(null), contractDuration: fact(null),
  };
  return {
    generalInformation: info,
    financialRequirements: { emdAmount: fact(null), tenderProcessingFee: fact(null), minimumAnnualTurnover: sourcedFact(turnover, 4, turnover), netWorthRequirements: fact(null), performanceSecurity: fact(null), paymentConditions: set([]), penaltyAmounts: set([]) },
    eligibilityRequirements: { companyRegistration: set([]), minimumExperience: set([]), previousProjectRequirements: set([evidence(projects, 7, projects)]), requiredCertifications: set([evidence(certification, 9, certification)]), technicalQualifications: set([]), financialQualifications: set([]), disqualificationConditions: set([]) },
    requiredDocuments: { registrationCertificates: set([]), gstCertificates: set([]), pan: set([]), auditedFinancialStatements: set([]), workCompletionCertificates: set([]), experienceDocuments: set([]), technicalDocuments: set([]), otherMandatoryAttachments: set([]) },
    technicalSpecifications: { scopeOfWork: set([]), deliverables: set([]), equipmentRequirements: set([evidence("Preferred: the bidder should have water testing equipment.", 12, "Preferred: the bidder should have water testing equipment.")]), technicalStandards: set([]), serviceRequirements: set([]) },
    riskAnalysis: { strictDeadlines: set([]), financialRisks: set([]), penaltyClauses: set([]), terminationClauses: set([]), unfavorablePaymentTerms: set([]), unusualContractualObligations: set([]) },
  };
}

function profile({ turnover = ["60000000", "61000000", "59000000"], iso = "ISO 9001:2015", projectCount = "5", includeIsoDocument = true, conflict = false, includeFinancialDocument = true } = {}) {
  const documents = [];
  const add = (name, field, text, pageNumber = 1) => documents.push({ id: `${field}-${documents.length}`, name, size: 100, field, uploadedAt: "2026-11-25T00:00:00.000Z", status: "complete", pages: [{ pageNumber, reference: `Page ${pageNumber}`, text }] });
  if (includeFinancialDocument) add("Audited statements.pdf", "financial.minimumAnnualTurnover", turnover.map((amount, index) => `Annual turnover INR ${amount} for financial year ${index + 1}.`).join("\n"), 3);
  if (includeIsoDocument) {
    add("ISO certificate.pdf", "eligibility.requiredCertifications", `ISO 9001:2015 ${iso ? "certificate is valid" : ""}.`, 2);
    if (conflict) add("Certificate note.pdf", "eligibility.requiredCertifications", "ISO 9001:2015 certificate is not valid and has expired.", 3);
  }
  add("Project references.pdf", "eligibility.previousProjectRequirements", `Completed projects: ${projectCount} similar projects for public agencies.`, 5);
  add("Equipment inventory.pdf", "technical.equipmentRequirements", "Testing equipment available for water quality assessment.", 6);
  return {
    id: "test-company", basic: { legalName: "Northstar Works Pvt Ltd", registrationNumber: "U12345MH2010PTC123456", companyType: "Private Limited", incorporationDate: "2010-02-01", gstin: "27ABCDE1234F1Z5", pan: "ABCDE1234F", registeredAddress: "Pune, Maharashtra", industry: "Water infrastructure" },
    financial: { turnover: [{ year: "FY 2023–24", amount: turnover[0] ?? "" }, { year: "FY 2024–25", amount: turnover[1] ?? "" }, { year: "FY 2025–26", amount: turnover[2] ?? "" }], netWorth: "10000000", workingCapital: "15000000", financialStatements: "Audited annual statements for the last three years." },
    experience: { yearsOfOperation: "16", completedProjects: projectCount, ongoingProjects: "2", governmentExperience: "Public water projects", completionCertificates: "Project completion certificates on file." },
    certifications: { iso, msme: "", startup: "", industrySpecific: "", other: "" },
    capabilities: { technicalStaff: "Engineers", equipment: "Testing equipment", infrastructure: "Regional service office", expertise: "Water automation systems" }, documents,
  };
}

async function assess(companyProfile) {
  const response = await fetch(`${origin}/api/eligibility`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ tenderId: "test-tender", analysis: tenderAnalysis(), companyProfile }) });
  const payload = await response.json();
  assert.equal(response.status, 200, JSON.stringify(payload));
  assert.equal(payload.ok, true);
  return payload.report;
}

const full = await assess(profile());
assert.equal(full.overall, "ELIGIBLE");
assert.equal(full.mandatory.total, 3);
assert.equal(full.mandatory.verified, 3);
assert.equal(full.suitability.assessedRequirements, 1);
console.log("PASS fully qualified company");

const failed = await assess(profile({ turnover: ["30000000", "30000000", "30000000"] }));
assert.equal(failed.overall, "NOT_ELIGIBLE");
assert.ok(failed.suitability.score > 0, "a positive suitability score must not override a failed mandatory condition");
assert.ok(failed.findings.some(item => item.id === "financial.minimumAnnualTurnover" && item.status === "NOT_MET"));
console.log("PASS company failing a mandatory condition");

const noFinancial = await assess(profile({ turnover: ["", "", ""], includeFinancialDocument: false }));
assert.equal(noFinancial.overall, "NEEDS_VERIFICATION");
assert.equal(noFinancial.findings.find(item => item.id === "financial.minimumAnnualTurnover")?.status, "MISSING");
console.log("PASS missing financial information");

const incomplete = await assess(profile({ includeIsoDocument: false }));
assert.equal(incomplete.overall, "NEEDS_VERIFICATION");
assert.equal(incomplete.findings.find(item => item.id.startsWith("eligibility.requiredCertifications"))?.status, "MISSING");
console.log("PASS incomplete documentation");

const conflicting = await assess(profile({ conflict: true }));
assert.equal(conflicting.overall, "NEEDS_VERIFICATION");
assert.equal(conflicting.findings.find(item => item.id.startsWith("eligibility.requiredCertifications"))?.status, "NEEDS_REVIEW");
console.log("PASS conflicting company evidence");

assert.equal(full.mandatory.total, 3);
assert.ok(full.findings.filter(item => item.mandatory === true).length > 1);
console.log("PASS tender with multiple mandatory requirements");
