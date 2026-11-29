import { analyzeTenderDocument, GeminiServiceError } from "@/lib/gemini";
import { AnalyzeTenderRequestSchema } from "@/types/tender-analysis";
import { apiAuthFailure } from "@/lib/supabase/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_JSON_BYTES = 10 * 1024 * 1024;
const MAX_EXTRACTED_CHARACTERS = 1_500_000;

function jsonError(code: string, message: string, status: number) {
  return Response.json({ ok: false, error: { code, message } }, { status });
}

async function readLimitedBody(request: Request): Promise<string> {
  if (!request.body) throw new GeminiServiceError("empty_request", "The analysis request has no body.", 400);
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_JSON_BYTES) {
        await reader.cancel();
        throw new GeminiServiceError("request_too_large", "The extracted document payload is too large to analyze in one request.", 413);
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  return new TextDecoder().decode(Buffer.concat(chunks.map(chunk => Buffer.from(chunk))));
}

export async function POST(request: Request) {
  const authFailure = await apiAuthFailure();
  if (authFailure) return authFailure;
  const contentType = request.headers.get("content-type") ?? "";
  if (!contentType.toLowerCase().includes("application/json")) {
    return jsonError("invalid_content_type", "Send extracted PDF text as application/json.", 415);
  }

  const contentLength = Number(request.headers.get("content-length"));
  if (Number.isFinite(contentLength) && contentLength > MAX_JSON_BYTES) {
    return jsonError("request_too_large", "The extracted document payload is too large to analyze in one request.", 413);
  }

  try {
    const raw = await readLimitedBody(request);
    let body: unknown;
    try {
      body = JSON.parse(raw);
    } catch {
      return jsonError("invalid_json", "The analysis request must contain valid JSON.", 400);
    }
    const parsed = AnalyzeTenderRequestSchema.safeParse(body);
    if (!parsed.success) {
      return jsonError("invalid_request", "The extracted document payload is missing required page text or contains invalid values.", 400);
    }

    const { extraction } = parsed.data;
    if (extraction.status === "ocr_required" || extraction.status === "no_text") {
      return jsonError("ocr_required", "This document has no selectable text. Run OCR before analyzing it.", 422);
    }
    if (!extraction.totalPages || extraction.pages.length !== extraction.totalPages) {
      return jsonError("incomplete_page_data", "Every extracted page must be supplied so TenderLens can retain page-level citations.", 400);
    }
    const pageNumbers = extraction.pages.map(page => page.pageNumber).sort((a, b) => a - b);
    if (pageNumbers.some((number, index) => number !== index + 1)) {
      return jsonError("invalid_page_references", "Page references must cover the complete document using physical page numbers.", 400);
    }
    const characterCount = extraction.pages.reduce((total, page) => total + page.text.length, 0);
    if (characterCount > MAX_EXTRACTED_CHARACTERS) {
      return jsonError("request_too_large", `This document contains more than ${MAX_EXTRACTED_CHARACTERS.toLocaleString()} extracted characters. No text was truncated; split it into smaller PDFs and retry.`, 413);
    }
    if (characterCount === 0) {
      return jsonError("no_extractable_text", "No selectable text was extracted from this document. OCR is required before tender analysis.", 422);
    }

    const result = await analyzeTenderDocument(parsed.data);
    return Response.json({ ok: true, documentName: parsed.data.document?.name ?? "Tender document", ...result });
  } catch (error) {
    if (error instanceof GeminiServiceError) return jsonError(error.code, error.message, error.status);
    return jsonError("analysis_failed", "TenderLens could not complete the analysis. Retry the request.", 502);
  }
}
