import { PageTitle } from "@/components/ui";
import { CompanyProfileWorkspace } from "@/components/company/company-profile-workspace";

export default function CompanyPage() {
  return <><PageTitle eyebrow="Organization" title="Company Profile" description="Maintain company qualifications and attach source documents used to assess tender eligibility."/><CompanyProfileWorkspace/></>;
}
