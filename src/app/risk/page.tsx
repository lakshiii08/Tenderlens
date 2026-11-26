import { PageTitle } from "@/components/ui";
import { RiskDashboard } from "@/components/risk/risk-dashboard";

export default function RiskPage() {
  return <><PageTitle eyebrow="Commercial review" title="Risk Analysis" description="Assess source-backed financial, contractual, operational, technical, and compliance exposure before committing bid resources."/><RiskDashboard/></>;
}
