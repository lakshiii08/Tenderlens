import { z } from "zod";
import { TenderAnalysisSchema } from "@/types/tender-analysis";

export const RiskCategorySchema = z.enum(["FINANCIAL", "LEGAL_CONTRACTUAL", "OPERATIONAL", "TECHNICAL", "COMPLIANCE"]);
export const RiskSeveritySchema = z.enum(["LOW", "MEDIUM", "HIGH", "CRITICAL"]);
export const RiskLikelihoodSchema = z.enum(["LOW", "MEDIUM", "HIGH"]);
export const RiskConfidenceSchema = z.enum(["LOW", "MEDIUM", "HIGH"]);

export const ModelRiskFindingSchema = z.object({
  title: z.string().min(1).max(180),
  description: z.string().min(1).max(1600),
  category: RiskCategorySchema,
  severity: RiskSeveritySchema,
  likelihood: RiskLikelihoodSchema,
  potentialBusinessImpact: z.string().min(1).max(1200),
  recommendedMitigation: z.string().min(1).max(1200),
  sourcePageNumber: z.number().int().positive(),
  relevantClause: z.string().max(500).nullable(),
  supportingQuotation: z.string().min(1).max(1600),
  confidence: RiskConfidenceSchema,
  basis: z.enum(["FACT", "INTERPRETATION"]),
});

export const ModelRiskOutputSchema = z.object({
  findings: z.array(ModelRiskFindingSchema).max(300),
});

export const RiskFindingSchema = ModelRiskFindingSchema.extend({
  riskId: z.string().min(1).max(40),
  sourceReferences: z.array(z.object({ pageNumber: z.number().int().positive(), relevantClause: z.string().nullable(), supportingQuotation: z.string().min(1) })).min(1),
  requiresReview: z.boolean(),
  riskScore: z.number().min(0).max(12),
  priority: z.enum(["IMMEDIATE", "HIGH", "STANDARD", "LOW"]),
});

export const RiskAnalysisResultSchema = z.object({
  tender: z.object({ id: z.string(), title: z.string(), reference: z.string().nullable() }),
  model: z.string(),
  summary: z.string(),
  findings: z.array(RiskFindingSchema),
  scores: z.object({
    financial: z.number().min(0).max(100),
    legal: z.number().min(0).max(100),
    operational: z.number().min(0).max(100),
    technical: z.number().min(0).max(100),
    compliance: z.number().min(0).max(100),
    overall: z.number().min(0).max(100),
    weights: z.object({ financial: z.number(), legal: z.number(), operational: z.number(), technical: z.number(), compliance: z.number() }),
  }),
  severityDistribution: z.object({ critical: z.number().int().nonnegative(), high: z.number().int().nonnegative(), medium: z.number().int().nonnegative(), low: z.number().int().nonnegative() }),
  coverage: z.object({ totalPages: z.number().int().nonnegative(), analyzedPages: z.number().int().nonnegative(), analyzedChunks: z.number().int().positive(), complete: z.boolean(), warning: z.string().nullable() }),
  generatedAt: z.string(),
});

export const RiskAnalysisRequestSchema = z.object({
  tenderId: z.string().min(1).max(160),
  analysis: TenderAnalysisSchema,
  pages: z.array(z.object({ pageNumber: z.number().int().positive(), pageLabel: z.string().max(100).optional(), reference: z.string().max(120), text: z.string().max(250_000) })).max(1500),
}).strict();

export type RiskCategory = z.infer<typeof RiskCategorySchema>;
export type RiskSeverity = z.infer<typeof RiskSeveritySchema>;
export type RiskLikelihood = z.infer<typeof RiskLikelihoodSchema>;
export type ModelRiskFinding = z.infer<typeof ModelRiskFindingSchema>;
export type RiskAnalysisResult = z.infer<typeof RiskAnalysisResultSchema>;
export type RiskAnalysisRequest = z.infer<typeof RiskAnalysisRequestSchema>;
