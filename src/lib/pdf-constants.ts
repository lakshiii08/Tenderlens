// Leave room for multipart boundaries and headers under Vercel's 20 MiB
// large-request-body limit when that platform feature is enabled.
export const MAX_PDF_BYTES = 19 * 1024 * 1024;
