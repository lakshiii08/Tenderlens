import type { ProposalType } from "@/types/proposal";

export const proposalTypeLabels: Record<ProposalType, string> = {
  TECHNICAL: "Technical proposal",
  FINANCIAL: "Financial proposal",
  COMPANY_PROFILE: "Company profile",
  EXECUTION_PLAN: "Project execution plan",
  COMPLIANCE_MATRIX: "Compliance matrix",
};

export const proposalSections: Record<ProposalType, Array<{ key: string; title: string }>> = {
  TECHNICAL: [
    { key: "technical.executive_summary", title: "Executive summary" },
    { key: "technical.requirements", title: "Understanding of project requirements" },
    { key: "technical.solution", title: "Proposed technical solution" },
    { key: "technical.methodology", title: "Methodology" },
    { key: "technical.implementation", title: "Implementation approach" },
    { key: "technical.capabilities", title: "Technical capabilities" },
    { key: "technical.quality", title: "Quality assurance plan" },
    { key: "technical.testing", title: "Testing and deployment" },
    { key: "technical.maintenance", title: "Maintenance and support" },
  ],
  FINANCIAL: [
    { key: "financial.cost_breakdown", title: "Cost breakdown" },
    { key: "financial.itemized_quotation", title: "Item-wise quotation" },
    { key: "financial.taxes", title: "Taxes and applicable charges" },
    { key: "financial.total", title: "Total estimated bid value" },
    { key: "financial.payment_milestones", title: "Payment milestones" },
    { key: "financial.assumptions", title: "Commercial assumptions" },
  ],
  COMPANY_PROFILE: [
    { key: "company.introduction", title: "Company introduction" },
    { key: "company.registration", title: "Registration information" },
    { key: "company.experience", title: "Previous experience" },
    { key: "company.projects", title: "Relevant projects" },
    { key: "company.certifications", title: "Certifications" },
    { key: "company.capabilities", title: "Technical capabilities" },
    { key: "company.financial", title: "Financial qualifications" },
  ],
  EXECUTION_PLAN: [
    { key: "execution.phases", title: "Project phases" },
    { key: "execution.timeline", title: "Timeline" },
    { key: "execution.milestones", title: "Milestones" },
    { key: "execution.resources", title: "Resource allocation" },
    { key: "execution.deliverables", title: "Deliverables" },
    { key: "execution.quality", title: "Quality control" },
    { key: "execution.risks", title: "Risk mitigation" },
  ],
  COMPLIANCE_MATRIX: [
    { key: "compliance.overview", title: "Compliance overview" },
    { key: "compliance.response", title: "Tender compliance response" },
  ],
};

export const allProposalTypes: ProposalType[] = ["TECHNICAL", "FINANCIAL", "COMPANY_PROFILE", "EXECUTION_PLAN", "COMPLIANCE_MATRIX"];
