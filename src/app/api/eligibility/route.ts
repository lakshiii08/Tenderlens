import { evaluateEligibility } from "@/lib/eligibility-engine";
import { EligibilityRequestSchema } from "@/types/eligibility";
import { apiAuthFailure } from "@/lib/supabase/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_REQUEST_BYTES = 12 * 1024 * 1024;

function error(code: string, message: string, status: number) {
  return Response.json({ ok: false, error: { code, message } }, { status });
}

async function readBody(request: Request): Promise<string> {
  if (!request.body) throw new Error("The request has no body.");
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
        throw new RangeError("Request exceeds the supported 12 MB limit.");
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
  if (!(request.headers.get("content-type") ?? "").toLowerCase().includes("application/json")) {
    return error("invalid_content_type", "Send the tender analysis and company profile as application/json.", 415);
  }
  const contentLength = Number(request.headers.get("content-length"));
  if (Number.isFinite(contentLength) && contentLength > MAX_REQUEST_BYTES) {
    return error("request_too_large", "Supporting evidence exceeds the 12 MB assessment limit. Remove or reduce document text and retry.", 413);
  }
  try {
    let raw: string;
    try { raw = await readBody(request); }
    catch (cause) {
      if (cause instanceof RangeError) return error("request_too_large", cause.message, 413);
      return error("invalid_request_body", "The eligibility request could not be read.", 400);
    }
    let body: unknown;
    try { body = JSON.parse(raw); }
    catch { return error("invalid_json", "The eligibility request must contain valid JSON.", 400); }
    const parsed = EligibilityRequestSchema.safeParse(body);
    if (!parsed.success) return error("invalid_request", "Tender analysis or company profile did not match the required schema.", 400);
    const result = evaluateEligibility({ tenderId: parsed.data.tenderId ?? "provided-analysis", analysis: parsed.data.analysis, profile: parsed.data.companyProfile, pageReferences: parsed.data.pageReferences });
    return Response.json({ ok: true, report: result });
  } catch {
    return error("eligibility_failed", "TenderLens could not complete this eligibility assessment.", 500);
  }
}
