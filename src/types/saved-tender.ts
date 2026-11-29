import type { TenderAnalysis } from "@/types/tender-analysis";

export interface SavedTenderAnalysis {
  id: string;
  name: string;
  title: string;
  reference: string | null;
  analyzedAt: string;
  pageReferences?: Array<{ pageNumber: number; reference: string }>;
  pages?: Array<{ pageNumber: number; pageLabel: string; reference: string; text: string }>;
  extractionComplete?: boolean;
  documentPath?: string;
  analysis: TenderAnalysis;
}
