import { z } from "zod";
import { CompanyProfileSchema } from "@/types/company";
import { EligibilityResultSchema } from "@/types/eligibility";
import { TenderAnalysisSchema } from "@/types/tender-analysis";
import { RiskAnalysisResultSchema } from "@/types/risk-analysis";
import { ProposalDraftSchema } from "@/types/proposal";

export const PdfReportTypeSchema = z.enum(["SCREENING", "ELIGIBILITY", "RISK", "TECHNICAL_BID", "FINANCIAL_BID", "COMPLETE_BID_PACKAGE"]);

export const PdfReportRequestSchema = z.object({
  type: PdfReportTypeSchema,
  tenderId: z.string().min(1).max(160),
  tender: z.object({ id: z.string(), title: z.string().max(300), reference: z.string().nullable(), analyzedAt: z.string(), totalPages: z.number().int().nonnegative(), analysis: TenderAnalysisSchema }).strict(),
  company: CompanyProfileSchema,
  eligibility: EligibilityResultSchema.nullable(),
  risk: RiskAnalysisResultSchema.nullable(),
  proposal: ProposalDraftSchema.nullable(),
  packageSections: z.array(z.object({ title: z.string().max(180), subtitle: z.string().max(300), rows: z.array(z.object({ label: z.string().max(180), value: z.string().max(5000) })).max(300) })).max(20).optional(),
}).strict().superRefine((input, context) => {
  if (input.tender.id !== input.tenderId) context.addIssue({ code: "custom", path: ["tenderId"], message: "Tender selection does not match the selected tender data." });
  if (input.eligibility && (input.eligibility.tender.id !== input.tenderId || input.eligibility.company.id !== input.company.id)) context.addIssue({ code: "custom", path: ["eligibility"], message: "Eligibility assessment does not match the selected company and tender." });
  if (input.risk && input.risk.tender.id !== input.tenderId) context.addIssue({ code: "custom", path: ["risk"], message: "Risk report does not match the selected tender." });
  if (input.proposal && (input.proposal.tenderId !== input.tenderId || input.proposal.companyId !== input.company.id)) context.addIssue({ code: "custom", path: ["proposal"], message: "Proposal does not match the selected company and tender." });
  if (["ELIGIBILITY", "TECHNICAL_BID", "FINANCIAL_BID"].includes(input.type) && !input.eligibility) context.addIssue({ code: "custom", path: ["eligibility"], message: "An eligibility assessment is required for this report." });
  if (input.type === "RISK" && !input.risk) context.addIssue({ code: "custom", path: ["risk"], message: "A saved risk assessment is required for this report." });
  if (input.type === "TECHNICAL_BID" && (!input.proposal || input.proposal.proposalType !== "TECHNICAL")) context.addIssue({ code: "custom", path: ["proposal"], message: "Select a technical bid proposal for this report." });
  if (input.type === "FINANCIAL_BID" && (!input.proposal || input.proposal.proposalType !== "FINANCIAL")) context.addIssue({ code: "custom", path: ["proposal"], message: "Select a financial bid proposal for this report." });
  if (input.type === "COMPLETE_BID_PACKAGE" && !input.packageSections?.length) context.addIssue({ code: "custom", path: ["packageSections"], message: "Choose at least one document for the bid package." });
});

export type PdfReportType = z.infer<typeof PdfReportTypeSchema>;
export type PdfReportRequest = z.infer<typeof PdfReportRequestSchema>;
