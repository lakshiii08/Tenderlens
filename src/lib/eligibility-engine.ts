import type { CompanyProfile, ProfileDocument } from "@/types/company";
import type { TenderAnalysis, TenderEvidence } from "@/types/tender-analysis";

export type EligibilityStatus = "VERIFIED" | "NOT_MET" | "MISSING" | "NEEDS_REVIEW";
type Requirement = { id: string; category: string; title: string; mandatory: boolean | null; weight: number; evidence: TenderEvidence };
type CompanyEvidence = { documentName: string; field: string; pageNumber: number; pageReference: string; quote: string };
export interface EligibilityFinding {
  id: string; category: string; title: string; requirement: string; threshold: string | null; mandatory: boolean | null; weight: number;
  status: EligibilityStatus; companyInformation: string | null; companyEvidence: CompanyEvidence[];
  tenderSource: { pageNumbers: number[]; pages: string[]; clause: string | null };
  explanation: string;
}
export interface EligibilityResult {
  company: { id: string; legalName: string };
  tender: { id: string; title: string; reference: string | null };
  overall: "ELIGIBLE" | "NOT_ELIGIBLE" | "NEEDS_VERIFICATION";
  mandatory: { total: number; verified: number; failed: number; missing: number; needsReview: number; unclassified: number };
  suitability: { score: number; assessedRequirements: number; weights: { verified: number; notMet: number; missing: number; needsReview: number } };
  findings: EligibilityFinding[];
  missingDocuments: string[];
  failedMandatoryRequirements: string[];
  recommendations: string[];
  generatedAt: string;
}

const keys = (object: object) => Object.keys(object);
const mandatoryTerms = /\b(mandatory|must|shall|required to|is required|eligibility condition|otherwise rejected|disqualified)\b/i;
const optionalTerms = /\b(optional|may provide|desirable|preferred|should|where applicable|not mandatory)\b/i;

function requirementsFrom(analysis: TenderAnalysis): Requirement[] {
  const result: Requirement[] = [];
  const addFact = (category: string, title: string, evidence: TenderEvidence) => {
    if (!evidence.value) return;
    const source = `${evidence.value} ${evidence.explanation} ${evidence.supportingQuote ?? ""}`;
    const explicit = mandatoryTerms.test(source);
    result.push({ id: `${category}.${title}`, category, title, mandatory: optionalTerms.test(source) ? false : explicit ? true : null, weight: 3, evidence });
  };
  const addSet = (category: string, title: string, items: TenderEvidence[], weight = 2) => {
    items.forEach((evidence, index) => {
      if (!evidence.value) return;
      const source = `${evidence.value} ${evidence.explanation} ${evidence.supportingQuote ?? ""}`;
      const explicit = mandatoryTerms.test(source);
      result.push({ id: `${category}.${title}.${index + 1}`, category, title, mandatory: optionalTerms.test(source) ? false : explicit ? true : null, weight, evidence });
    });
  };
  const fin = analysis.financialRequirements;
  for (const field of ["emdAmount", "tenderProcessingFee", "minimumAnnualTurnover", "netWorthRequirements", "performanceSecurity"] as const) addFact("financial", field, fin[field]);
  for (const field of ["companyRegistration", "minimumExperience", "previousProjectRequirements", "requiredCertifications", "technicalQualifications", "financialQualifications", "disqualificationConditions"] as const) addSet("eligibility", field, analysis.eligibilityRequirements[field].items);
  for (const field of keys(analysis.requiredDocuments) as (keyof TenderAnalysis["requiredDocuments"])[]) addSet("documents", field, analysis.requiredDocuments[field].items, 1);
  for (const field of ["equipmentRequirements", "technicalStandards", "serviceRequirements"] as const) addSet("technical", field, analysis.technicalSpecifications[field].items, 1);
  return result;
}

function companyFacts(profile: CompanyProfile): Record<string, string> {
  return {
    "company.registration": profile.basic.registrationNumber,
    "company.companyRegistration": profile.basic.registrationNumber,
    "company.gst": profile.basic.gstin,
    "company.gstCertificates": profile.basic.gstin,
    "company.pan": profile.basic.pan,
    "company.registrationCertificates": profile.basic.legalName,
    "financial.emdAmount": profile.financial.workingCapital,
    "financial.tenderProcessingFee": profile.financial.workingCapital,
    "financial.minimumAnnualTurnover": profile.financial.turnover.map(row => row.amount).filter(Boolean).join("; "),
    "financial.netWorthRequirements": profile.financial.netWorth,
    "financial.performanceSecurity": profile.financial.workingCapital,
    "eligibility.companyRegistration": profile.basic.companyType || profile.basic.registrationNumber,
    "eligibility.minimumExperience": profile.experience.yearsOfOperation,
    "eligibility.previousProjectRequirements": profile.experience.completedProjects,
    "eligibility.requiredCertifications": [profile.certifications.iso, profile.certifications.msme, profile.certifications.startup, profile.certifications.industrySpecific, profile.certifications.other].filter(Boolean).join("; "),
    "eligibility.technicalQualifications": [profile.capabilities.technicalStaff, profile.capabilities.expertise].filter(Boolean).join("; "),
    "eligibility.financialQualifications": [profile.financial.netWorth, profile.financial.workingCapital, profile.financial.turnover.map(row => row.amount).filter(Boolean).join("; ")].filter(Boolean).join("; "),
    "eligibility.disqualificationConditions": [profile.experience.governmentExperience, profile.certifications.msme].filter(Boolean).join("; "),
    "eligibility.financialStatements": profile.financial.financialStatements,
    "eligibility.workCompletionCertificates": profile.experience.completionCertificates,
    "eligibility.experienceDocuments": [profile.experience.governmentExperience, profile.experience.completionCertificates].filter(Boolean).join("; "),
    "eligibility.technicalDocuments": [profile.capabilities.equipment, profile.capabilities.infrastructure, profile.capabilities.expertise].filter(Boolean).join("; "),
    "documents.registrationCertificates": profile.basic.legalName || profile.basic.registrationNumber,
    "documents.gstCertificates": profile.basic.gstin,
    "documents.pan": profile.basic.pan,
    "documents.auditedFinancialStatements": profile.financial.financialStatements,
    "documents.workCompletionCertificates": profile.experience.completionCertificates,
    "documents.experienceDocuments": [profile.experience.governmentExperience, profile.experience.completionCertificates].filter(Boolean).join("; "),
    "documents.technicalDocuments": [profile.capabilities.equipment, profile.capabilities.infrastructure, profile.capabilities.expertise].filter(Boolean).join("; "),
    "documents.otherMandatoryAttachments": "",
    "technical.equipmentRequirements": profile.capabilities.equipment,
    "technical.technicalStandards": profile.capabilities.expertise,
    "technical.serviceRequirements": profile.capabilities.infrastructure,
  };
}

function normalize(value: string): string {
  return value.normalize("NFKC").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

function words(value: string): string[] {
  return normalize(value).split(/\s+/).filter(word => word.length > 2);
}

function compareValue(left: string, right: string): boolean {
  const a = normalize(left);
  const b = normalize(right);
  if (!a || !b) return false;
  if (a.includes(b) || b.includes(a)) return true;
  const rightWords = [...new Set(words(right))];
  if (rightWords.length === 0) return false;
  return rightWords.filter(word => a.includes(word)).length / rightWords.length >= 0.8;
}

function documentsFor(profile: CompanyProfile, requirement: Requirement): ProfileDocument[] {
  const field = requirement.id.toLowerCase();
  const tokens = field.split(".").flatMap(part => part.split(/(?=[A-Z])/).map(normalize)).filter(token => token && !["eligibility", "financial", "documents", "technical"].includes(token) && !/^\d+$/.test(token));
  return profile.documents.filter(document => {
    const docField = normalize(document.field);
    return tokens.some(token => docField.includes(token)) || docField === "general" || docField === "supporting evidence";
  });
}

function extractDocumentEvidence(documents: ProfileDocument[], companyInformation: string): CompanyEvidence[] {
  return documents.flatMap(document => document.pages.flatMap(page => {
    const excerpt = page.text;
    const claims = companyInformation.split(";").map(value => value.trim()).filter(Boolean);
    const matchedClaim = claims.find(claim => compareValue(excerpt, claim));
    if (!excerpt.trim() || !matchedClaim) return [];
    const normalizedText = normalize(excerpt);
    const query = normalize(matchedClaim);
    let quote = excerpt.slice(0, 320).trim();
    if (query) {
      const fragment = words(companyInformation).find(word => normalizedText.includes(word));
      if (fragment) {
        const idx = normalizedText.indexOf(fragment);
        quote = excerpt.slice(Math.max(0, idx - 90), Math.min(excerpt.length, idx + 230)).trim();
      }
    }
    return [{ documentName: document.name, field: document.field, pageNumber: page.pageNumber, pageReference: page.reference, quote }];
  }));
}

function parseMoney(value: string): number | null {
  const matches = [...value.matchAll(/(?:₹|\bINR\b|\bRs\.?\s*)\s*([\d,]+(?:\.\d+)?)\s*(crores?|cr|lakhs?|lacs?|million|thousand)?/gi)];
  const candidate = matches.at(-1);
  if (!candidate) {
    const plain = value.trim().match(/^([\d,]+(?:\.\d+)?)$/);
    return plain ? Number(plain[1].replace(/,/g, "")) : null;
  }
  const amount = Number(candidate[1].replace(/,/g, ""));
  if (!Number.isFinite(amount)) return null;
  const unit = candidate[2]?.toLowerCase() ?? "";
  const scale = /crore|cr/.test(unit) ? 10_000_000 : /lakh|lac/.test(unit) ? 100_000 : /million/.test(unit) ? 1_000_000 : /thousand/.test(unit) ? 1_000 : 1;
  return amount * scale;
}

function objectiveComparison(requirement: Requirement, profile: CompanyProfile, companyInformation: string): "met" | "not_met" | null {
  const key = requirement.id;
  const thresholdText = requirement.evidence.value ?? "";
  const threshold = parseMoney(thresholdText);
  let amount: number | null = null;
  if (key === "financial.minimumAnnualTurnover" && threshold !== null) {
    const figures = profile.financial.turnover.map(row => parseMoney(row.amount)).filter((item): item is number => item !== null);
    if (figures.length < 3) return null;
    amount = figures.reduce((sum, item) => sum + item, 0) / figures.length;
  } else if (key === "financial.netWorthRequirements" && threshold !== null) amount = parseMoney(profile.financial.netWorth);
  else if (["financial.emdAmount", "financial.tenderProcessingFee", "financial.performanceSecurity"].includes(key) && threshold !== null) amount = parseMoney(profile.financial.workingCapital);
  if (amount !== null && threshold !== null) return amount >= threshold ? "met" : "not_met";

  if (key.startsWith("eligibility.minimumExperience") || key.startsWith("eligibility.previousProjectRequirements")) {
    const required = thresholdText.match(/\b(\d+(?:\.\d+)?)\b/);
    const availableText = key.startsWith("eligibility.minimumExperience") ? profile.experience.yearsOfOperation : profile.experience.completedProjects;
    const available = Number(availableText);
    if (!required || !Number.isFinite(available)) return null;
    return available >= Number(required[1]) ? "met" : "not_met";
  }

  if (key.startsWith("eligibility.requiredCertifications")) {
    const markers = thresholdText.match(/\b(?:ISO\s*\d+(?::\d+)?|BIS\s*\d+|IS\s*\d+|GSTIN|PAN|MSME|Udyam|Startup India)\b/gi) ?? [];
    if (!markers.length) return null;
    return markers.every(marker => normalize(companyInformation).includes(normalize(marker))) ? "met" : "not_met";
  }

  if (key.startsWith("company.") || key.startsWith("documents.")) return "met";
  return null;
}

function evaluate(requirement: Requirement, profile: CompanyProfile, facts: Record<string, string>, pageReferences?: Array<{ pageNumber: number; reference: string }>): EligibilityFinding {
  const companyInformation = facts[requirement.id] || facts[requirement.id.replace(/\.\d+$/, "")] || null;
  const docs = documentsFor(profile, requirement);
  const companyEvidence = companyInformation ? extractDocumentEvidence(docs, companyInformation) : [];
  let status: EligibilityStatus;
  let explanation: string;
  if (!companyInformation) {
    status = "MISSING";
    explanation = "The company profile does not contain information for this requirement.";
  } else if (docs.length === 0) {
    status = "MISSING";
    explanation = "A company claim is present, but no supporting document is attached to this profile field.";
  } else if (companyEvidence.length === 0) {
    status = "NEEDS_REVIEW";
    explanation = "A document is attached, but its extracted text did not directly confirm the profile information. Review the source document.";
  } else if (docs.some(document => document.pages.some(page => /\b(not certified|not valid|invalid|expired|revoked|no longer|does not meet|failed qualification)\b/i.test(page.text)))) {
    status = "NEEDS_REVIEW";
    explanation = "Attached company documents contain potentially conflicting or adverse wording. Review all cited pages before relying on the profile claim.";
  } else if (objectiveComparison(requirement, profile, companyInformation) === "not_met") {
    status = "NOT_MET";
    explanation = "The attached company evidence supports available information that is below the tender threshold or does not meet the named qualification.";
  } else if (objectiveComparison(requirement, profile, companyInformation) === "met") {
    status = requirement.mandatory === null ? "NEEDS_REVIEW" : "VERIFIED";
    explanation = requirement.mandatory === null ? "The available company evidence appears to meet the condition, but mandatory status is not explicit in the analyzed source." : "The available company evidence matches the tender condition. Authenticity has not been independently verified.";
  } else if (requirement.mandatory === null) {
    status = "NEEDS_REVIEW";
    explanation = "The company evidence matches, but the analyzed tender text does not make this condition's mandatory status explicit.";
  } else {
    status = "NEEDS_REVIEW";
    explanation = "The company document matches the profile information, but TenderLens could not compare this condition reliably. Review the source clauses and company evidence.";
  }
  return {
    id: requirement.id,
    category: requirement.category,
    title: requirement.title.replace(/([A-Z])/g, " $1").replace(/^./, char => char.toUpperCase()),
    requirement: requirement.evidence.value ?? "Not specified",
    threshold: requirement.evidence.value,
    mandatory: requirement.mandatory,
    weight: requirement.weight,
    status,
    companyInformation,
    companyEvidence,
    tenderSource: { pageNumbers: requirement.evidence.sourcePageNumbers, pages: requirement.evidence.sourcePageNumbers.map(number => pageReferences?.find(page => page.pageNumber === number)?.reference ?? `Page ${number}`), clause: requirement.evidence.supportingQuote },
    explanation,
  };
}

export function evaluateEligibility(input: { tenderId: string; analysis: TenderAnalysis; profile: CompanyProfile; pageReferences?: Array<{ pageNumber: number; reference: string }> }): EligibilityResult {
  const title = input.analysis.generalInformation.tenderTitle.value ?? "Tender";
  const reference = input.analysis.generalInformation.tenderReferenceNumber.value;
  const requirements = requirementsFrom(input.analysis);
  const facts = companyFacts(input.profile);
  const findings = requirements.map(requirement => evaluate(requirement, input.profile, facts, input.pageReferences));
  const mandatory = findings.filter(item => item.mandatory !== false);
  const failed = mandatory.filter(item => item.mandatory === true && item.status === "NOT_MET");
  const missing = mandatory.filter(item => item.status === "MISSING");
  const needsReview = mandatory.filter(item => item.status === "NEEDS_REVIEW");
  const verified = mandatory.filter(item => item.mandatory === true && item.status === "VERIFIED");
  const unclassified = mandatory.filter(item => item.mandatory === null);
  const overall = failed.length ? "NOT_ELIGIBLE" : missing.length || needsReview.length || unclassified.length || !mandatory.length ? "NEEDS_VERIFICATION" : "ELIGIBLE";
  const suitabilityRows = findings.filter(item => item.mandatory === false);
  const points = { VERIFIED: 1, NOT_MET: 0, MISSING: 0.2, NEEDS_REVIEW: 0.5 } as const;
  const totalWeight = suitabilityRows.reduce((total, item) => total + item.weight, 0);
  const score = totalWeight ? Math.round(suitabilityRows.reduce((total, item) => total + points[item.status] * item.weight, 0) / totalWeight * 100) : 0;
  const countSuitabilityStatus = (status: EligibilityStatus) => suitabilityRows.filter(item => item.status === status).length;
  const missingDocuments = [...new Set(findings.filter(item => item.status === "MISSING").map(item => `${item.title}: supporting document for ${item.requirement}`))];
  const failedMandatoryRequirements = failed.map(item => item.title);
  const recommendations = [
    ...(missingDocuments.length ? ["Attach supporting company documents to every missing requirement, then reassess."] : []),
    ...(needsReview.length || unclassified.length ? ["Review ambiguous tender conditions, mandatory status, and conflicting company evidence manually."] : []),
    ...(failed.length ? ["At least one mandatory condition failed; suitability cannot change this result."] : []),
    ...(!failed.length && !missing.length && !needsReview.length && mandatory.length ? ["All identified mandatory conditions have matching document text; verify document authenticity and tender interpretation before bidding."] : []),
    ...(suitabilityRows.some(item => item.status === "NOT_MET") ? ["Address non-mandatory gaps in the bid plan; they affect suitability but do not determine mandatory eligibility."] : []),
  ];
  return {
    company: { id: input.profile.id, legalName: input.profile.basic.legalName || "Unnamed company" },
    tender: { id: input.tenderId, title, reference },
    overall,
    mandatory: { total: mandatory.length, verified: verified.length, failed: failed.length, missing: missing.length, needsReview: needsReview.length, unclassified: unclassified.length },
    suitability: { score, assessedRequirements: suitabilityRows.length, weights: { verified: countSuitabilityStatus("VERIFIED"), notMet: countSuitabilityStatus("NOT_MET"), missing: countSuitabilityStatus("MISSING"), needsReview: countSuitabilityStatus("NEEDS_REVIEW") } },
    findings,
    missingDocuments,
    failedMandatoryRequirements,
    recommendations,
    generatedAt: new Date().toISOString(),
  };
}
