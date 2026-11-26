import { renderPdf } from "@hyper-elements/react/pdf";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { PdfReportRequestSchema } from "@/types/pdf-report";
import type { PdfReportRequest } from "@/types/pdf-report";
import {
  CompleteBidPackageDocument, EligibilityDocument, FinancialBidDocument,
  RiskIntelligenceDocument, TechnicalBidDocument, TenderScreeningDocument,
} from "@/lib/pdf/report-templates";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_REQUEST_BYTES = 15 * 1024 * 1024;
function error(code: string, message: string, status: number) { return Response.json({ ok: false, error: { code, message } }, { status }); }
function documentForInput(input: PdfReportRequest) {
  return input.type === "SCREENING" ? <TenderScreeningDocument input={input} />
    : input.type === "ELIGIBILITY" ? <EligibilityDocument input={input} />
      : input.type === "RISK" ? <RiskIntelligenceDocument input={input} />
        : input.type === "TECHNICAL_BID" ? <TechnicalBidDocument input={input} />
          : input.type === "FINANCIAL_BID" ? <FinancialBidDocument input={input} />
            : <CompleteBidPackageDocument input={input} />;
}

async function limitedJson(request: Request): Promise<unknown> {
  if (!request.body) throw new Error("empty_body");
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_REQUEST_BYTES) { await reader.cancel(); throw new Error("too_large"); }
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  return JSON.parse(new TextDecoder().decode(Buffer.concat(chunks.map(chunk => Buffer.from(chunk)))));
}

export async function POST(request: Request) {
  if (!(request.headers.get("content-type") ?? "").toLowerCase().includes("application/json")) return error("invalid_content_type", "Send report inputs as application/json.", 415);
  const length = Number(request.headers.get("content-length"));
  if (Number.isFinite(length) && length > MAX_REQUEST_BYTES) return error("report_request_too_large", "Selected report data exceeds the 15 MB limit.", 413);
  try {
    const body = await limitedJson(request);
    const parsed = PdfReportRequestSchema.safeParse(body);
    if (!parsed.success) return error("invalid_report_data", "Report data is incomplete or does not match the selected tender, company, analysis, or proposal.", 400);
    const input = parsed.data;
    const component = documentForInput(input);
    const fontFiles = path.join(process.cwd(), "public", "fonts");
    const [regularFont, boldFont] = await Promise.all([
      readFile(path.join(fontFiles, "tenderlens-noto-regular.woff")),
      readFile(path.join(fontFiles, "tenderlens-noto-bold.woff")),
    ]);
    const { pdf, diagnostics } = await renderPdf(component, { fonts: [
      { family: "TenderLens Noto Sans", src: regularFont, weight: 400 },
      { family: "TenderLens Noto Sans", src: boldFont, weight: 700 },
    ] });
    const title = input.type.toLowerCase().replaceAll("_", "-");
    const filename = `tenderlens-${title}-${input.tenderId.slice(0, 24).replace(/[^a-zA-Z0-9-]/g, "-")}.pdf`;
    return new Response(Buffer.from(pdf), { headers: {
      "Content-Type": "application/pdf", "Content-Disposition": `inline; filename="${filename}"`,
      "Cache-Control": "no-store, private", "X-Content-Type-Options": "nosniff",
      "X-Hyper-Elements-Diagnostics": String(diagnostics.length), "X-Report-Filename": filename,
    } });
  } catch (cause) {
    if (cause instanceof Error && cause.message === "too_large") return error("report_request_too_large", "Selected report data exceeds the 15 MB limit.", 413);
    if (cause instanceof SyntaxError) return error("invalid_json", "The report request must contain valid JSON.", 400);
    if (cause instanceof Error && cause.message === "empty_body") return error("empty_request", "Provide data for the report to render.", 400);
    return error("pdf_render_failed", "Hyper Elements could not render this report. Review the selected source data and try again.", 500);
  }
}
