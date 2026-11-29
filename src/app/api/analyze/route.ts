import Busboy from "busboy";
import { Readable, Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import { extractPdfText, PdfExtractionError } from "@/lib/pdf-extractor";
import { MAX_PDF_BYTES } from "@/lib/pdf-constants";
import { apiAuthFailure } from "@/lib/supabase/auth";
import { hasSupabaseConfig } from "@/lib/supabase/config";
import { getApiUser } from "@/lib/supabase/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_MULTIPART_OVERHEAD = 128 * 1024;
const MAX_REQUEST_BYTES = MAX_PDF_BYTES + MAX_MULTIPART_OVERHEAD;

interface UploadedFile {
  buffer: Buffer;
  name: string;
  mimeType: string;
}

class UploadRequestError extends Error {
  constructor(public readonly code: string, message: string, public readonly status: number) {
    super(message);
  }
}

function jsonError(code: string, message: string, status: number) {
  return Response.json({ ok: false, error: { code, message } }, { status });
}

async function readMultipartPdf(request: Request, contentType: string): Promise<UploadedFile> {
  if (!request.body) throw new UploadRequestError("empty_request", "The upload request has no body.", 400);

  const parser = Busboy({
    headers: { "content-type": contentType },
    // Busboy truncates when the limit is reached, so allow one sentinel byte
    // and enforce the inclusive 19 MiB file maximum after collection.
    limits: { fileSize: MAX_PDF_BYTES + 1, files: 1, fields: 0, parts: 2, headerPairs: 32 },
  });
  let receivedBytes = 0;
  const state: { uploadError: UploadRequestError | null; uploaded: UploadedFile | null } = {
    uploadError: null,
    uploaded: null,
  };
  let fileCount = 0;

  parser.on("file", (fieldName, stream, info) => {
    fileCount += 1;
    if (fieldName !== "file" || fileCount !== 1) {
      state.uploadError = new UploadRequestError("invalid_file_field", "Send exactly one PDF in the `file` form field.", 400);
      stream.resume();
      return;
    }

    const chunks: Buffer[] = [];
    stream.on("limit", () => {
      state.uploadError = new UploadRequestError("file_too_large", "PDF files must be 19 MiB or smaller.", 413);
    });
    stream.on("data", (chunk: Buffer) => chunks.push(chunk));
    stream.on("end", () => {
      if (stream.truncated) {
        state.uploadError = new UploadRequestError("file_too_large", "PDF files must be 19 MiB or smaller.", 413);
        return;
      }
      state.uploaded = { buffer: Buffer.concat(chunks), name: info.filename || "upload.pdf", mimeType: info.mimeType };
    });
  });
  parser.on("field", () => {
    state.uploadError = new UploadRequestError("unexpected_form_field", "Send only the PDF file in the `file` form field.", 400);
  });
  parser.on("filesLimit", () => {
    state.uploadError = new UploadRequestError("too_many_files", "Upload one PDF at a time.", 400);
  });
  parser.on("fieldsLimit", () => {
    state.uploadError = new UploadRequestError("too_many_fields", "Unexpected multipart form fields were provided.", 400);
  });
  parser.on("partsLimit", () => {
    state.uploadError = new UploadRequestError("too_many_parts", "Send exactly one PDF file and no additional form fields.", 400);
  });

  const limiter = new Transform({
    transform(chunk: Buffer | string, _encoding, callback) {
      const bytes = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      receivedBytes += bytes.byteLength;
      if (receivedBytes > MAX_REQUEST_BYTES) {
        callback(new UploadRequestError("file_too_large", "PDF files must be 19 MiB or smaller.", 413));
        return;
      }
      callback(null, bytes);
    },
  });

  try {
    const source = Readable.fromWeb(request.body as import("node:stream/web").ReadableStream<Uint8Array>);
    await pipeline(source, limiter, parser);
  } catch (error) {
    if (error instanceof UploadRequestError) throw error;
    throw new UploadRequestError("invalid_multipart", "The upload form could not be read. Choose a PDF and try again.", 400);
  }

  if (state.uploadError) throw state.uploadError;
  if (!state.uploaded) throw new UploadRequestError("missing_file", "No PDF was found in the upload form.", 400);
  const uploaded = state.uploaded;
  if (uploaded.buffer.byteLength > MAX_PDF_BYTES) {
    throw new UploadRequestError("file_too_large", "PDF files must be 19 MiB or smaller.", 413);
  }
  if (!uploaded.name.toLowerCase().endsWith(".pdf") || (uploaded.mimeType && uploaded.mimeType !== "application/pdf")) {
    throw new UploadRequestError("invalid_file_type", "Only PDF files are accepted.", 415);
  }
  if (uploaded.buffer.byteLength === 0) throw new UploadRequestError("empty_file", "The selected PDF is empty.", 400);
  return uploaded;
}

export async function POST(request: Request) {
  const authFailure = await apiAuthFailure();
  if (authFailure) return authFailure;
  const contentType = request.headers.get("content-type") ?? "";
  if (!contentType.toLowerCase().startsWith("multipart/form-data;")) {
    return jsonError("invalid_content_type", "Send the PDF as multipart/form-data.", 415);
  }

  const contentLength = Number(request.headers.get("content-length"));
  if (Number.isFinite(contentLength) && contentLength > MAX_REQUEST_BYTES) {
    return jsonError("file_too_large", "PDF files must be 19 MiB or smaller.", 413);
  }

  try {
    const upload = await readMultipartPdf(request, contentType);
    const result = await extractPdfText(new Uint8Array(upload.buffer), upload.name, upload.buffer.byteLength);
    let storagePath: string | undefined;
    if (hasSupabaseConfig()) {
      const auth = await getApiUser();
      if (!auth) return jsonError("unauthorized", "Sign in to continue.", 401);
      const kind = request.headers.get("x-tenderlens-document-kind") === "company" ? "company-documents" : "tender-documents";
      const safeName = upload.name.replace(/[^a-zA-Z0-9._-]/g, "-").slice(-150) || "document.pdf";
      storagePath = `${auth.user.id}/uploads/${crypto.randomUUID()}-${safeName}`;
      const { error: storageError } = await auth.supabase.storage.from(kind).upload(storagePath, upload.buffer, { contentType: "application/pdf", upsert: false });
      if (storageError) return jsonError("document_save_failed", "The PDF could not be saved securely. Check your private storage bucket setup and retry.", 500);
    }
    return Response.json({ ok: true, ...result, ...(storagePath ? { storagePath } : {}) });
  } catch (error) {
    if (error instanceof UploadRequestError || error instanceof PdfExtractionError) {
      return jsonError(error.code, error.message, error.status);
    }
    return jsonError("pdf_extraction_failed", "TenderLens could not process this PDF. Try another file.", 422);
  }
}
