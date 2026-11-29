import { generateProposalContent, GeminiServiceError } from "@/lib/gemini";
import { GenerateProposalRequestSchema } from "@/types/proposal";
import { apiAuthFailure } from "@/lib/supabase/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_REQUEST_BYTES = 14 * 1024 * 1024;
const MAX_SOURCE_CHARACTERS = 1_800_000;

function jsonError(code: string, message: string, status: number) {
  return Response.json({ ok: false, error: { code, message } }, { status });
}

async function readLimitedBody(request: Request): Promise<string> {
  if (!request.body) throw new GeminiServiceError("empty_request", "The proposal request has no body.", 400);
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_REQUEST_BYTES) {
        await reader.cancel();
        throw new GeminiServiceError("proposal_request_too_large", "Tender and company source data exceeds the 14 MB request limit. No source content was truncated.", 413);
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
    return jsonError("invalid_content_type", "Send proposal inputs as application/json.", 415);
  }
  const contentLength = Number(request.headers.get("content-length"));
  if (Number.isFinite(contentLength) && contentLength > MAX_REQUEST_BYTES) {
    return jsonError("proposal_request_too_large", "Tender and company source data exceeds the 14 MB request limit.", 413);
  }

  try {
    const raw = await readLimitedBody(request);
    let body: unknown;
    try { body = JSON.parse(raw); }
    catch { return jsonError("invalid_json", "The proposal request must contain valid JSON.", 400); }
    const parsed = GenerateProposalRequestSchema.safeParse(body);
    if (!parsed.success) return jsonError("invalid_request", "Proposal type, tender analysis, page sources, or company profile is missing or invalid.", 400);
    const input = parsed.data;
    if (input.pages.length === 0 || input.pages.some((page, index) => page.pageNumber !== index + 1)) {
      return jsonError("incomplete_tender_pages", "Provide complete tender pages in physical page order to generate source-cited content.", 400);
    }
    if (input.eligibility && (input.eligibility.tender.id !== input.tenderId || input.eligibility.company.id !== input.companyProfile.id)) {
      return jsonError("assessment_mismatch", "The eligibility assessment does not match the selected tender and company.", 400);
    }
    if (input.risk && input.risk.tender.id !== input.tenderId) {
      return jsonError("assessment_mismatch", "The risk assessment does not match the selected tender.", 400);
    }
    const sourceCharacters = input.pages.reduce((sum, page) => sum + page.text.length, 0) + input.companyProfile.documents.reduce((sum, document) => sum + document.pages.reduce((pageSum, page) => pageSum + page.text.length, 0), 0);
    if (sourceCharacters > MAX_SOURCE_CHARACTERS) {
      return jsonError("source_context_too_large", `Source text exceeds ${MAX_SOURCE_CHARACTERS.toLocaleString()} characters. Remove unrelated supporting documents and retry; no text was truncated.`, 413);
    }

    const result = await generateProposalContent(input);
    return Response.json({ ok: true, ...result });
  } catch (cause) {
    if (cause instanceof GeminiServiceError) return jsonError(cause.code, cause.message, cause.status);
    return jsonError("proposal_generation_failed", "TenderLens could not generate the requested proposal content. Retry the request.", 502);
  }
}
