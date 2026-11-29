import { z } from "zod";

export const ProfileDocumentSchema = z.object({
  id: z.string().min(1).max(100),
  name: z.string().min(1).max(260),
  size: z.number().int().nonnegative(),
  field: z.string().min(1).max(100),
  uploadedAt: z.string(),
  storagePath: z.string().max(1000).optional(),
  status: z.enum(["complete", "ocr_required", "no_text"]),
  pages: z.array(z.object({
    pageNumber: z.number().int().positive(),
    reference: z.string().max(100),
    text: z.string().max(120_000),
  })).max(1500),
});

export const CompanyProfileSchema = z.object({
  id: z.string().min(1).max(100),
  updatedAt: z.string().optional(),
  basic: z.object({
    legalName: z.string().max(300), registrationNumber: z.string().max(100), companyType: z.string().max(100),
    incorporationDate: z.string().max(50), gstin: z.string().max(30), pan: z.string().max(20),
    registeredAddress: z.string().max(1000), industry: z.string().max(200),
  }),
  financial: z.object({
    turnover: z.array(z.object({ year: z.string().max(20), amount: z.string().max(50) })).max(3),
    netWorth: z.string().max(50), workingCapital: z.string().max(50), financialStatements: z.string().max(1000),
  }),
  experience: z.object({
    yearsOfOperation: z.string().max(20), completedProjects: z.string().max(20), ongoingProjects: z.string().max(20),
    governmentExperience: z.string().max(2000), completionCertificates: z.string().max(2000),
  }),
  certifications: z.object({
    iso: z.string().max(1000), msme: z.string().max(500), startup: z.string().max(500),
    industrySpecific: z.string().max(1500), other: z.string().max(1500),
  }),
  capabilities: z.object({
    technicalStaff: z.string().max(1000), equipment: z.string().max(1500), infrastructure: z.string().max(1500), expertise: z.string().max(2000),
  }),
  documents: z.array(ProfileDocumentSchema).max(100),
}).strict();

export type CompanyProfile = z.infer<typeof CompanyProfileSchema>;
export type ProfileDocument = z.infer<typeof ProfileDocumentSchema>;

export function emptyCompanyProfile(): CompanyProfile {
  return {
    id: "default-company",
    basic: { legalName: "", registrationNumber: "", companyType: "", incorporationDate: "", gstin: "", pan: "", registeredAddress: "", industry: "" },
    financial: { turnover: [{ year: "FY 2023–24", amount: "" }, { year: "FY 2024–25", amount: "" }, { year: "FY 2025–26", amount: "" }], netWorth: "", workingCapital: "", financialStatements: "" },
    experience: { yearsOfOperation: "", completedProjects: "", ongoingProjects: "", governmentExperience: "", completionCertificates: "" },
    certifications: { iso: "", msme: "", startup: "", industrySpecific: "", other: "" },
    capabilities: { technicalStaff: "", equipment: "", infrastructure: "", expertise: "" },
    documents: [],
  };
}
