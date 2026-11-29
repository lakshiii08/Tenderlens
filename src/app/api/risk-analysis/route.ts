import { analyzeTenderRisks, GeminiServiceError } from "@/lib/gemini";
import { RiskAnalysisRequestSchema, RiskAnalysisResultSchema } from "@/types/risk-analysis";
import { apiAuthFailure } from "@/lib/supabase/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_REQUEST_BYTES = 12 * 1024 * 1024;
const MAX_SOURCE_CHARACTERS = 1_500_000;

function jsonError(code: string, message: string, status: number) {
  return Response.json({ ok: false, error: { code, message } }, { status });
}

async function readLimitedBody(request: Request): Promise<string> {
  if (!request.body) throw new GeminiServiceError("empty_request", "The risk analysis request has no body.", 400);
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let bytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > MAX_REQUEST_BYTES) {
        await reader.cancel();
        throw new GeminiServiceError("request_too_large", "The tender source payload exceeds the 12 MB risk analysis limit. No pages were skipped; split the tender into smaller documents.", 413);
      }
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  return new TextDecoder().decode(Buffer.concat(chunks.map(chunk => Buffer.from(chunk))));
}

export async function POST(request: Request) {
  const authFailure = await apiAuthFailure();
  if (authFailure) return authFailure;
  if (!(request.headers.get("content-type") ?? "").toLowerCase().includes("application/json")) {
    return jsonError("invalid_content_type", "Send the analyzed tender and source pages as application/json.", 415);
  }
  const contentLength = Number(request.headers.get("content-length"));
  if (Number.isFinite(contentLength) && contentLength > MAX_REQUEST_BYTES) {
    return jsonError("request_too_large", "The tender source payload exceeds the 12 MB risk analysis limit.", 413);
  }

  try {
    const raw = await readLimitedBody(request);
    let body: unknown;
    try { body = JSON.parse(raw); }
    catch { return jsonError("invalid_json", "The risk request must contain valid JSON.", 400); }
    const parsed = RiskAnalysisRequestSchema.safeParse(body);
    if (!parsed.success) return jsonError("invalid_request", "Tender analysis or page-level source data is missing or invalid.", 400);
    const { pages } = parsed.data;
    if (!pages.length || pages.some((page, index) => page.pageNumber !== index + 1)) {
      return jsonError("invalid_page_references", "Supply every tender page in physical page order so risk citations remain verifiable.", 400);
    }
    const sourceCharacters = pages.reduce((total, page) => total + page.text.length, 0);
    if (sourceCharacters > MAX_SOURCE_CHARACTERS) {
      return jsonError("tender_too_large", `The tender has more than ${MAX_SOURCE_CHARACTERS.toLocaleString()} extracted characters. No text was truncated; split the document and retry.`, 413);
    }
    if (!sourceCharacters) return jsonError("no_extractable_text", "No selectable tender text is available. OCR is required for scanned documents.", 422);

    const result = await analyzeTenderRisks(parsed.data);
    const validated = RiskAnalysisResultSchema.safeParse(result);
    if (!validated.success) return jsonError("invalid_risk_result", "Risk analysis returned data that failed server validation. Retry the analysis.", 502);
    return Response.json({ ok: true, report: validated.data });
  } catch (cause) {
    if (!(cause instanceof GeminiServiceError)) console.error("Unexpected risk-analysis error", cause instanceof Error ? cause.name : typeof cause);
    if (cause instanceof GeminiServiceError) return jsonError(cause.code, cause.message, cause.status);
    return jsonError("risk_analysis_failed", "TenderLens could not complete this risk analysis. Retry the request.", 502);
  }
}
