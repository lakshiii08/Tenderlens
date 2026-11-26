import { z } from "zod";
import { CompanyProfileSchema } from "@/types/company";
import { TenderAnalysisSchema } from "@/types/tender-analysis";

const EligibilityStatusSchema = z.enum(["VERIFIED", "NOT_MET", "MISSING", "NEEDS_REVIEW"]);

export const EligibilityResultSchema = z.object({
  company: z.object({ id: z.string(), legalName: z.string() }),
  tender: z.object({ id: z.string(), title: z.string(), reference: z.string().nullable() }),
  overall: z.enum(["ELIGIBLE", "NOT_ELIGIBLE", "NEEDS_VERIFICATION"]),
  mandatory: z.object({ total: z.number().int().nonnegative(), verified: z.number().int().nonnegative(), failed: z.number().int().nonnegative(), missing: z.number().int().nonnegative(), needsReview: z.number().int().nonnegative(), unclassified: z.number().int().nonnegative() }),
  suitability: z.object({ score: z.number().min(0).max(100), assessedRequirements: z.number().int().nonnegative(), weights: z.object({ verified: z.number().int().nonnegative(), notMet: z.number().int().nonnegative(), missing: z.number().int().nonnegative(), needsReview: z.number().int().nonnegative() }) }),
  findings: z.array(z.object({
    id: z.string(), category: z.string(), title: z.string(), requirement: z.string(), threshold: z.string().nullable(), mandatory: z.boolean().nullable(), weight: z.number(),
    status: EligibilityStatusSchema, companyInformation: z.string().nullable(),
    companyEvidence: z.array(z.object({ documentName: z.string(), field: z.string(), pageNumber: z.number().int().positive(), pageReference: z.string(), quote: z.string() })),
    tenderSource: z.object({ pageNumbers: z.array(z.number().int().positive()), pages: z.array(z.string()), clause: z.string().nullable() }), explanation: z.string(),
  })),
  missingDocuments: z.array(z.string()), failedMandatoryRequirements: z.array(z.string()), recommendations: z.array(z.string()), generatedAt: z.string(),
}).strict();

export type EligibilityResult = z.infer<typeof EligibilityResultSchema>;

export const EligibilityRequestSchema = z.object({
  tenderId: z.string().min(1).max(160).optional(),
  pageReferences: z.array(z.object({ pageNumber: z.number().int().positive(), reference: z.string().max(100) })).max(1500).optional(),
  analysis: TenderAnalysisSchema,
  companyProfile: CompanyProfileSchema,
}).strict();

export type EligibilityRequest = z.infer<typeof EligibilityRequestSchema>;
