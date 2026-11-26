import { z } from "zod";
import { CompanyProfileSchema } from "@/types/company";
import { EligibilityResultSchema } from "@/types/eligibility";
import { TenderAnalysisSchema } from "@/types/tender-analysis";
import { RiskAnalysisResultSchema } from "@/types/risk-analysis";

export const ProposalTypeSchema = z.enum(["TECHNICAL", "FINANCIAL", "COMPANY_PROFILE", "EXECUTION_PLAN", "COMPLIANCE_MATRIX"]);
export const ProposalStatusSchema = z.enum(["DRAFT", "IN_REVIEW", "APPROVED", "EXPORTED"]);
export const ProposalContentTypeSchema = z.enum(["VERIFIED_FACT", "SUGGESTED", "REQUIRES_INPUT"]);
export const ProposalSourceTypeSchema = z.enum(["TENDER", "COMPANY_PROFILE", "COMPANY_DOCUMENT", "ELIGIBILITY", "RISK"]);

export const ProposalCitationSchema = z.object({
  sourceType: ProposalSourceTypeSchema,
  reference: z.string().min(1).max(300),
  pageNumber: z.number().int().positive().nullable(),
  quote: z.string().min(1).max(1600),
});

export const ProposalBlockSchema = z.object({
  id: z.string().min(1).max(100),
  content: z.string().max(20_000),
  contentType: ProposalContentTypeSchema,
  citations: z.array(ProposalCitationSchema).max(12),
});

export const ProposalSectionSchema = z.object({
  id: z.string().min(1).max(100),
  key: z.string().min(1).max(100),
  title: z.string().min(1).max(180),
  blocks: z.array(ProposalBlockSchema).max(100),
  lastGeneratedAt: z.string(),
});

export const ProposalPricingItemSchema = z.object({
  id: z.string().min(1).max(100),
  description: z.string().max(500),
  quantity: z.number().nonnegative().nullable(),
  unit: z.string().max(80),
  unitPrice: z.number().nonnegative().nullable(),
  taxPercent: z.number().min(0).max(100).nullable(),
  sourcePageNumber: z.number().int().positive().nullable(),
  sourceQuote: z.string().max(1600).nullable(),
});

export const ComplianceMatrixItemSchema = z.object({
  requirement: z.string(), mandatory: z.boolean().nullable(), companyResponse: z.string().nullable(),
  supportingEvidence: z.array(z.object({ documentName: z.string(), pageNumber: z.number().int().positive(), pageReference: z.string(), quote: z.string() })),
  complianceStatus: z.enum(["VERIFIED", "NOT_MET", "MISSING", "NEEDS_REVIEW"]),
  tenderPageNumbers: z.array(z.number().int().positive()), clauseReference: z.string().nullable(), explanation: z.string(),
});

const ProposalSnapshotSchema = z.object({
  title: z.string(), sections: z.array(ProposalSectionSchema), pricingItems: z.array(ProposalPricingItemSchema), complianceMatrix: z.array(ComplianceMatrixItemSchema),
});

export const ProposalVersionSchema = z.object({ version: z.number().int().positive(), createdAt: z.string(), note: z.string().max(300), snapshot: ProposalSnapshotSchema });

export const ProposalDraftSchema = z.object({
  id: z.string().min(1).max(100),
  tenderId: z.string().min(1).max(160), tenderName: z.string().max(300), tenderReference: z.string().nullable(),
  companyId: z.string().min(1).max(100), companyName: z.string().max(300),
  proposalType: ProposalTypeSchema, title: z.string().min(1).max(300),
  status: ProposalStatusSchema, qualificationWarning: z.boolean(),
  sections: z.array(ProposalSectionSchema).max(100), pricingItems: z.array(ProposalPricingItemSchema).max(200),
  complianceMatrix: z.array(ComplianceMatrixItemSchema).max(500),
  eligibilitySummary: EligibilityResultSchema.nullable(), riskSummary: RiskAnalysisResultSchema.nullable(),
  createdAt: z.string(), updatedAt: z.string(), approvedAt: z.string().nullable(),
  versions: z.array(ProposalVersionSchema).max(200),
}).strict();

export const ModelProposalCitationSchema = ProposalCitationSchema;
export const ModelProposalBlockSchema = z.object({
  content: z.string().min(1).max(20_000),
  contentType: ProposalContentTypeSchema,
  citations: z.array(ModelProposalCitationSchema).max(12),
});
export const ModelProposalSectionSchema = z.object({ key: z.string().min(1).max(100), title: z.string().min(1).max(180), blocks: z.array(ModelProposalBlockSchema).max(30) });
export const ModelProposalOutputSchema = z.object({
  sections: z.array(ModelProposalSectionSchema).max(20),
  pricingItems: z.array(z.object({ description: z.string().min(1).max(500), quantity: z.number().nonnegative().nullable(), unit: z.string().max(80).nullable(), sourcePageNumber: z.number().int().positive().nullable(), sourceQuote: z.string().max(1600).nullable() })).max(100),
});

export const GenerateProposalRequestSchema = z.object({
  proposalType: ProposalTypeSchema,
  sectionKey: z.string().min(1).max(100).optional(),
  title: z.string().max(300).optional(),
  tenderId: z.string().min(1).max(160),
  analysis: TenderAnalysisSchema,
  pages: z.array(z.object({ pageNumber: z.number().int().positive(), pageLabel: z.string().max(100).optional(), reference: z.string().max(120), text: z.string().max(250_000) })).max(1500),
  companyProfile: CompanyProfileSchema,
  eligibility: EligibilityResultSchema.nullable().optional(),
  risk: RiskAnalysisResultSchema.nullable().optional(),
}).strict();

export type ProposalType = z.infer<typeof ProposalTypeSchema>;
export type ProposalStatus = z.infer<typeof ProposalStatusSchema>;
export type ProposalContentType = z.infer<typeof ProposalContentTypeSchema>;
export type ProposalCitation = z.infer<typeof ProposalCitationSchema>;
export type ProposalBlock = z.infer<typeof ProposalBlockSchema>;
export type ProposalSection = z.infer<typeof ProposalSectionSchema>;
export type ProposalPricingItem = z.infer<typeof ProposalPricingItemSchema>;
export type ComplianceMatrixItem = z.infer<typeof ComplianceMatrixItemSchema>;
export type ProposalVersion = z.infer<typeof ProposalVersionSchema>;
export type ProposalDraft = z.infer<typeof ProposalDraftSchema>;
export type GenerateProposalRequest = z.infer<typeof GenerateProposalRequestSchema>;
export type ModelProposalOutput = z.infer<typeof ModelProposalOutputSchema>;
