import { z } from "zod";

export const EvidenceSchema = z.object({
  value: z.string().nullable(),
  explanation: z.string(),
  sourcePageNumbers: z.array(z.number().int().positive()),
  supportingQuote: z.string().nullable(),
  confidence: z.enum(["high", "medium", "low"]),
});

const evidenceArray = z.array(EvidenceSchema);

const ModelGeneralInformationSchema = z.object({
  tenderTitle: EvidenceSchema,
  tenderReferenceNumber: EvidenceSchema,
  issuingOrganization: EvidenceSchema,
  department: EvidenceSchema,
  location: EvidenceSchema,
  publicationDate: EvidenceSchema,
  submissionDeadline: EvidenceSchema,
  bidOpeningDate: EvidenceSchema,
  estimatedContractValue: EvidenceSchema,
  contractDuration: EvidenceSchema,
});

const ModelFinancialRequirementsSchema = z.object({
  emdAmount: EvidenceSchema,
  tenderProcessingFee: EvidenceSchema,
  minimumAnnualTurnover: EvidenceSchema,
  netWorthRequirements: EvidenceSchema,
  performanceSecurity: EvidenceSchema,
  paymentConditions: evidenceArray,
  penaltyAmounts: evidenceArray,
});

const ModelEligibilityRequirementsSchema = z.object({
  companyRegistration: evidenceArray,
  minimumExperience: evidenceArray,
  previousProjectRequirements: evidenceArray,
  requiredCertifications: evidenceArray,
  technicalQualifications: evidenceArray,
  financialQualifications: evidenceArray,
  disqualificationConditions: evidenceArray,
});

const ModelRequiredDocumentsSchema = z.object({
  registrationCertificates: evidenceArray,
  gstCertificates: evidenceArray,
  pan: evidenceArray,
  auditedFinancialStatements: evidenceArray,
  workCompletionCertificates: evidenceArray,
  experienceDocuments: evidenceArray,
  technicalDocuments: evidenceArray,
  otherMandatoryAttachments: evidenceArray,
});

const ModelTechnicalSpecificationsSchema = z.object({
  scopeOfWork: evidenceArray,
  deliverables: evidenceArray,
  equipmentRequirements: evidenceArray,
  technicalStandards: evidenceArray,
  serviceRequirements: evidenceArray,
});

const ModelRiskAnalysisSchema = z.object({
  strictDeadlines: evidenceArray,
  financialRisks: evidenceArray,
  penaltyClauses: evidenceArray,
  terminationClauses: evidenceArray,
  unfavorablePaymentTerms: evidenceArray,
  unusualContractualObligations: evidenceArray,
});

/** The schema sent to Gemini for each source-preserving document chunk. */
export const ModelTenderAnalysisSchema = z.object({
  generalInformation: ModelGeneralInformationSchema,
  financialRequirements: ModelFinancialRequirementsSchema,
  eligibilityRequirements: ModelEligibilityRequirementsSchema,
  requiredDocuments: ModelRequiredDocumentsSchema,
  technicalSpecifications: ModelTechnicalSpecificationsSchema,
  riskAnalysis: ModelRiskAnalysisSchema,
});

const FactSchema = EvidenceSchema.extend({
  conflictingFindings: evidenceArray,
  requiresReview: z.boolean(),
});

const EvidenceSetSchema = z.object({
  items: evidenceArray,
  notSpecified: z.boolean(),
});

const GeneralInformationSchema = z.object({
  tenderTitle: FactSchema,
  tenderReferenceNumber: FactSchema,
  issuingOrganization: FactSchema,
  department: FactSchema,
  location: FactSchema,
  publicationDate: FactSchema,
  submissionDeadline: FactSchema,
  bidOpeningDate: FactSchema,
  estimatedContractValue: FactSchema,
  contractDuration: FactSchema,
});

const FinancialRequirementsSchema = z.object({
  emdAmount: FactSchema,
  tenderProcessingFee: FactSchema,
  minimumAnnualTurnover: FactSchema,
  netWorthRequirements: FactSchema,
  performanceSecurity: FactSchema,
  paymentConditions: EvidenceSetSchema,
  penaltyAmounts: EvidenceSetSchema,
});

const EligibilityRequirementsSchema = z.object({
  companyRegistration: EvidenceSetSchema,
  minimumExperience: EvidenceSetSchema,
  previousProjectRequirements: EvidenceSetSchema,
  requiredCertifications: EvidenceSetSchema,
  technicalQualifications: EvidenceSetSchema,
  financialQualifications: EvidenceSetSchema,
  disqualificationConditions: EvidenceSetSchema,
});

const RequiredDocumentsSchema = z.object({
  registrationCertificates: EvidenceSetSchema,
  gstCertificates: EvidenceSetSchema,
  pan: EvidenceSetSchema,
  auditedFinancialStatements: EvidenceSetSchema,
  workCompletionCertificates: EvidenceSetSchema,
  experienceDocuments: EvidenceSetSchema,
  technicalDocuments: EvidenceSetSchema,
  otherMandatoryAttachments: EvidenceSetSchema,
});

const TechnicalSpecificationsSchema = z.object({
  scopeOfWork: EvidenceSetSchema,
  deliverables: EvidenceSetSchema,
  equipmentRequirements: EvidenceSetSchema,
  technicalStandards: EvidenceSetSchema,
  serviceRequirements: EvidenceSetSchema,
});

const RiskAnalysisSchema = z.object({
  strictDeadlines: EvidenceSetSchema,
  financialRisks: EvidenceSetSchema,
  penaltyClauses: EvidenceSetSchema,
  terminationClauses: EvidenceSetSchema,
  unfavorablePaymentTerms: EvidenceSetSchema,
  unusualContractualObligations: EvidenceSetSchema,
});

export const TenderAnalysisSchema = z.object({
  generalInformation: GeneralInformationSchema,
  financialRequirements: FinancialRequirementsSchema,
  eligibilityRequirements: EligibilityRequirementsSchema,
  requiredDocuments: RequiredDocumentsSchema,
  technicalSpecifications: TechnicalSpecificationsSchema,
  riskAnalysis: RiskAnalysisSchema,
});

export const AnalyzeTenderRequestSchema = z.object({
  document: z.object({
    name: z.string().max(260).optional(),
  }).passthrough().optional(),
  extraction: z.object({
    status: z.enum(["complete", "ocr_required", "no_text"]).optional(),
    totalPages: z.number().int().nonnegative(),
    fullText: z.string().optional(),
    pages: z.array(z.object({
      pageNumber: z.number().int().positive(),
      pageLabel: z.string().optional(),
      reference: z.string().optional(),
      text: z.string(),
    })).max(1500),
  }),
}).strict();

export type TenderEvidence = z.infer<typeof EvidenceSchema>;
export type ModelTenderAnalysis = z.infer<typeof ModelTenderAnalysisSchema>;
export type TenderAnalysis = z.infer<typeof TenderAnalysisSchema>;
export type AnalyzeTenderRequest = z.infer<typeof AnalyzeTenderRequestSchema>;
