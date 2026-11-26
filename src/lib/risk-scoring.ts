import type { TenderAnalysis } from "@/types/tender-analysis";
import type { ModelRiskFinding, RiskAnalysisResult, RiskCategory } from "@/types/risk-analysis";

/** Category weights sum to 1.0. Keep adjustable per procurement domain. */
export const RISK_CATEGORY_WEIGHTS: Record<RiskCategory, number> = {
  FINANCIAL: 0.25,
  LEGAL_CONTRACTUAL: 0.25,
  OPERATIONAL: 0.2,
  TECHNICAL: 0.15,
  COMPLIANCE: 0.15,
};

const severityValue = { LOW: 1, MEDIUM: 2, HIGH: 3, CRITICAL: 4 } as const;
const likelihoodValue = { LOW: 1, MEDIUM: 2, HIGH: 3 } as const;

function priority(severity: ModelRiskFinding["severity"], likelihood: ModelRiskFinding["likelihood"]): "IMMEDIATE" | "HIGH" | "STANDARD" | "LOW" {
  if (severity === "CRITICAL" || (severity === "HIGH" && likelihood === "HIGH")) return "IMMEDIATE";
  if (severity === "HIGH" || (severity === "MEDIUM" && likelihood === "HIGH")) return "HIGH";
  if (severity === "MEDIUM") return "STANDARD";
  return "LOW";
}

const keyText = (value: string) => value.normalize("NFKC").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const normalizeSourceQuote = (value: string) => value.normalize("NFKC").replace(/[‐‑‒–—-]\s*\r?\n\s*/g, "").replace(/\s+/g, " ").trim().toLocaleLowerCase();

export function validateRiskSources(findings: ModelRiskFinding[], pages: Array<{ pageNumber: number; text: string }>): void {
  const pageText = new Map(pages.map(page => [page.pageNumber, normalizeSourceQuote(page.text)]));
  for (const finding of findings) {
    const source = pageText.get(finding.sourcePageNumber);
    const quote = normalizeSourceQuote(finding.supportingQuotation);
    if (!source || !quote || !source.includes(quote)) throw new Error(`Risk quotation does not match source page ${finding.sourcePageNumber}.`);
    if (finding.relevantClause && !source.includes(normalizeSourceQuote(finding.relevantClause))) throw new Error(`Risk clause does not match source page ${finding.sourcePageNumber}.`);
  }
}

export function buildRiskAnalysisResult(input: {
  tenderId: string;
  analysis: TenderAnalysis;
  model: string;
  findings: ModelRiskFinding[];
  totalPages: number;
  analyzedPages: number[];
  analyzedChunks: number;
}): RiskAnalysisResult {
  const grouped = new Map<string, ModelRiskFinding[]>();
  for (const finding of input.findings) {
    const key = `${finding.category}|${keyText(finding.title)}|${keyText(finding.supportingQuotation)}`;
    grouped.set(key, [...(grouped.get(key) ?? []), finding]);
  }

  const findings = [...grouped.values()].map((group, index) => {
    const first = group[0];
    const mostSevere = group.reduce((selected, finding) => severityValue[finding.severity] > severityValue[selected.severity] ? finding : selected, first);
    const mostLikely = group.reduce((selected, finding) => likelihoodValue[finding.likelihood] > likelihoodValue[selected.likelihood] ? finding : selected, first);
    const references = [...new Map(group.map(finding => [`${finding.sourcePageNumber}|${finding.supportingQuotation}`, {
      pageNumber: finding.sourcePageNumber,
      relevantClause: finding.relevantClause,
      supportingQuotation: finding.supportingQuotation,
    }])).values()];
    const assessmentChanged = group.some(finding => finding.severity !== first.severity || finding.likelihood !== first.likelihood);
    const riskScore = severityValue[mostSevere.severity] * likelihoodValue[mostLikely.likelihood];
    return {
      ...mostSevere,
      likelihood: mostLikely.likelihood,
      riskId: `RISK-${String(index + 1).padStart(4, "0")}`,
      sourceReferences: references,
      requiresReview: assessmentChanged || group.some(finding => finding.confidence !== "HIGH" || finding.basis === "INTERPRETATION"),
      riskScore,
      priority: priority(mostSevere.severity, mostLikely.likelihood),
    };
  });

  const categoryScore = (category: RiskCategory) => {
    const selected = findings.filter(finding => finding.category === category);
    if (!selected.length) return 0;
    const raw = selected.reduce((sum, finding) => sum + finding.riskScore, 0) / selected.length;
    return Math.round(raw / 12 * 100);
  };
  const scores = {
    financial: categoryScore("FINANCIAL"),
    legal: categoryScore("LEGAL_CONTRACTUAL"),
    operational: categoryScore("OPERATIONAL"),
    technical: categoryScore("TECHNICAL"),
    compliance: categoryScore("COMPLIANCE"),
  };
  const overall = Math.round(
    scores.financial * RISK_CATEGORY_WEIGHTS.FINANCIAL +
    scores.legal * RISK_CATEGORY_WEIGHTS.LEGAL_CONTRACTUAL +
    scores.operational * RISK_CATEGORY_WEIGHTS.OPERATIONAL +
    scores.technical * RISK_CATEGORY_WEIGHTS.TECHNICAL +
    scores.compliance * RISK_CATEGORY_WEIGHTS.COMPLIANCE,
  );
  const severityDistribution = {
    critical: findings.filter(item => item.severity === "CRITICAL").length,
    high: findings.filter(item => item.severity === "HIGH").length,
    medium: findings.filter(item => item.severity === "MEDIUM").length,
    low: findings.filter(item => item.severity === "LOW").length,
  };
  const title = input.analysis.generalInformation.tenderTitle.value ?? "Tender";
  const reference = input.analysis.generalInformation.tenderReferenceNumber.value;
  const complete = input.analyzedPages.length === input.totalPages;
  const warning = complete ? null : `Selectable text was unavailable on ${input.totalPages - input.analyzedPages.length} page(s). Review the full PDF before relying on this risk profile.`;
  const reviewCount = findings.filter(finding => finding.requiresReview).length;
  const summary = findings.length
    ? `${findings.length} distinct risks were identified with matching tender-page quotations.${reviewCount ? ` ${reviewCount} finding(s) are uncertain or interpretive and require review.` : ""}`
    : "No major risks were identified in the analyzed selectable text. This does not guarantee that the tender is risk-free.";

  return {
    tender: { id: input.tenderId, title, reference }, model: input.model, summary, findings,
    scores: { ...scores, overall, weights: {
      financial: RISK_CATEGORY_WEIGHTS.FINANCIAL,
      legal: RISK_CATEGORY_WEIGHTS.LEGAL_CONTRACTUAL,
      operational: RISK_CATEGORY_WEIGHTS.OPERATIONAL,
      technical: RISK_CATEGORY_WEIGHTS.TECHNICAL,
      compliance: RISK_CATEGORY_WEIGHTS.COMPLIANCE,
    } },
    severityDistribution,
    coverage: { totalPages: input.totalPages, analyzedPages: input.analyzedPages.length, analyzedChunks: input.analyzedChunks, complete, warning },
    generatedAt: new Date().toISOString(),
  };
}
