export type ExtractionStatus = "complete" | "ocr_required" | "no_text";

export interface PdfPageText {
  pageNumber: number;
  pageLabel: string;
  reference: string;
  text: string;
  links: Array<{ text: string; url: string }>;
}

export interface PdfMetadata {
  title?: string;
  author?: string;
  subject?: string;
  creator?: string;
  producer?: string;
  creationDate?: string;
  modificationDate?: string;
}

export interface PdfExtractionResult {
  storagePath?: string;
  document: { name: string; size: number; type: "application/pdf" };
  extraction: {
    status: ExtractionStatus;
    message: string;
    totalPages: number;
    characterCount: number;
    fullText: string;
    pages: PdfPageText[];
    metadata: PdfMetadata;
  };
}
