import { getPath } from "pdf-parse/worker";
import { FormatError, InvalidPDFException, PDFParse, PasswordException, type PageLinkResult } from "pdf-parse";
import { MAX_PDF_BYTES } from "@/lib/pdf-constants";
import type { PdfExtractionResult, PdfMetadata, PdfPageText } from "@/types/pdf";

PDFParse.setWorker(getPath());

export { MAX_PDF_BYTES };

export class PdfExtractionError extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly status: number,
  ) {
    super(message);
    this.name = "PdfExtractionError";
  }
}

function cleanString(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return trimmed || undefined;
}

function dateString(value: unknown): string | undefined {
  if (value instanceof Date && !Number.isNaN(value.getTime())) return value.toISOString();
  return cleanString(value);
}

function errorName(error: unknown): string {
  return error instanceof Error ? error.name : "";
}

export async function extractPdfText(data: Uint8Array, name: string, size: number): Promise<PdfExtractionResult> {
  if (!data.byteLength) throw new PdfExtractionError("empty_file", "The selected PDF is empty.", 400);
  if (data.byteLength > MAX_PDF_BYTES) throw new PdfExtractionError("file_too_large", "PDF files must be 19 MiB or smaller.", 413);
  if (new TextDecoder("ascii").decode(data.subarray(0, 5)) !== "%PDF-") {
    throw new PdfExtractionError("invalid_pdf", "The file does not have a valid PDF signature.", 415);
  }

  const parser = new PDFParse({ data });
  try {
    // pdf-parse shares one PDF.js document and worker per parser. Keep its
    // document operations sequential rather than racing them through Promise.all.
    const textResult = await parser.getText({ parseHyperlinks: true });
    const infoResult = await parser.getInfo({ parsePageInfo: true });

    const totalPages = Math.max(textResult.total, infoResult.total);
    if (totalPages < 1) throw new PdfExtractionError("empty_pdf", "This PDF does not contain any pages.", 422);

    const pageInfo = new Map<number, PageLinkResult>(infoResult.pages.map(page => [page.pageNumber, page]));
    const pages: PdfPageText[] = textResult.pages.map((page, index) => {
      const pageNumber = page.num || index + 1;
      const info = pageInfo.get(pageNumber);
      const pageLabel = info?.pageLabel?.trim() || String(pageNumber);
      return {
        pageNumber,
        pageLabel,
        reference: `Page ${pageLabel}`,
        text: page.text.trim(),
        links: info?.links ?? [],
      };
    });
    const fullText = pages.map(page => `${page.reference}\n${page.text}`).join("\n\n").trim();
    const characterCount = pages.reduce((total, page) => total + page.text.length, 0);
    const searchableCharacters = pages.reduce((total, page) => total + page.text.replace(/\s/g, "").length, 0);
    const minExpectedCharacters = Math.max(20, totalPages * 8);
    const hasInsufficientText = searchableCharacters < minExpectedCharacters;
    const embeddedImages = hasInsufficientText
      ? await parser.getImage({ imageThreshold: 0, imageBuffer: false, imageDataUrl: false })
      : null;
    const hasPageImages = embeddedImages?.pages.some(page => page.images.length > 0) ?? false;
    const ocrRequired = hasInsufficientText && hasPageImages;
    const noText = hasInsufficientText && !hasPageImages && characterCount === 0;

    const raw = (infoResult.info ?? {}) as Record<string, unknown>;
    const dates = infoResult.getDateNode();
    const metadata: PdfMetadata = {
      title: cleanString(raw.Title ?? raw.title),
      author: cleanString(raw.Author ?? raw.author),
      subject: cleanString(raw.Subject ?? raw.subject),
      creator: cleanString(raw.Creator ?? raw.creator),
      producer: cleanString(raw.Producer ?? raw.producer),
      creationDate: dateString(dates.CreationDate ?? dates.XmpCreateDate ?? raw.CreationDate),
      modificationDate: dateString(dates.ModDate ?? dates.XmpModifyDate ?? raw.ModDate),
    };

    return {
      document: { name, size, type: "application/pdf" },
      extraction: {
        status: ocrRequired ? "ocr_required" : noText ? "no_text" : "complete",
        message: ocrRequired
          ? "Very little selectable text was found and the PDF contains embedded images. This appears to be a scanned or image-only PDF; OCR is required to read its contents. No OCR has been performed."
          : noText
            ? "No selectable text or embedded images were found. This page may be blank; no OCR has been performed."
            : hasInsufficientText
              ? "Only a small amount of selectable text was found. Review the source document to confirm it is complete."
              : "Text was extracted from the PDF. Review the source document to confirm formatting and completeness.",
        totalPages,
        characterCount,
        fullText,
        pages,
        metadata,
      },
    };
  } catch (error) {
    if (error instanceof PdfExtractionError) throw error;
    const name = errorName(error);
    const message = error instanceof Error ? error.message : "PDF parsing failed.";
    if (error instanceof PasswordException || /password|encrypted/i.test(`${name} ${message}`)) {
      throw new PdfExtractionError("password_protected_pdf", "This PDF is password-protected. Remove its password and upload it again.", 422);
    }
    if (error instanceof InvalidPDFException || error instanceof FormatError || /invalid pdf|corrupt|format error/i.test(`${name} ${message}`)) {
      throw new PdfExtractionError("corrupted_pdf", "This PDF is corrupted or uses an unsupported format.", 422);
    }
    throw new PdfExtractionError("pdf_extraction_failed", "TenderLens could not read this PDF. It may be corrupted or unsupported.", 422);
  } finally {
    await parser.destroy().catch(() => undefined);
  }
}
