import { PageTitle } from "@/components/ui";
import { EligibilityWorkspace } from "@/components/eligibility/eligibility-workspace";

export default function EligibilityPage() {
  return <><PageTitle eyebrow="Qualification review" title="Eligibility Checker" description="Compare saved tender requirements with company information and supporting document text. Eligibility and suitability are assessed separately."/><EligibilityWorkspace/></>;
}
