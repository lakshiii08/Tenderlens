import { PageTitle } from "@/components/ui";
import { PdfUploadWorkspace } from "@/components/analyzer/pdf-upload-workspace";

export default function AnalyzerPage() {
  return <>
    <PageTitle eyebrow="Tender intake" title="Tender Analyzer" description="Upload a tender document to extract its selectable text, page references, and available metadata." />
    <PdfUploadWorkspace />
  </>;
}
