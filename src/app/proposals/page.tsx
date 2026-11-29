import { PageTitle } from "@/components/ui";
import { ProposalsWorkspace } from "@/components/proposals/proposals-workspace";

export default function ProposalsPage() {
  return <><PageTitle eyebrow="Bid management" title="Bid Proposals" description="Create evidence-backed proposal drafts, edit sections, review compliance, and export structured data for human review."/><ProposalsWorkspace/></>;
}
