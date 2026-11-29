import { cloudClient } from "./browser-data";

const allowedBuckets = ["tender-documents", "company-documents", "generated-reports", "bid-proposals"] as const;
export type PrivateBucket = typeof allowedBuckets[number];

async function ownedFile(bucket: string, path: string) {
  if (!allowedBuckets.includes(bucket as PrivateBucket)) throw new Error("Unknown private document bucket.");
  const { client, user } = await cloudClient();
  if (!path.startsWith(`${user.id}/`)) throw new Error("This document does not belong to your account.");
  return client.storage.from(bucket);
}

export async function createPrivateDownloadUrl(bucket: PrivateBucket, path: string, expiresInSeconds = 60) {
  const storage = await ownedFile(bucket, path);
  const { data, error } = await storage.createSignedUrl(path, Math.max(1, Math.min(expiresInSeconds, 3600)));
  if (error || !data?.signedUrl) throw new Error("Could not create a secure document download link.");
  return data.signedUrl;
}

export async function deletePrivateFile(bucket: PrivateBucket, path: string) {
  const storage = await ownedFile(bucket, path);
  const { error } = await storage.remove([path]);
  if (error) throw new Error("Could not delete the saved document.");
}

export async function listGeneratedReports() {
  const { client, user } = await cloudClient();
  const { data, error } = await client.from("generated_reports").select("id, tender_id, bucket_id, document_path, report_type, filename, created_at").eq("owner_id", user.id).order("created_at", { ascending: false });
  if (error) throw new Error("Could not load generated report history.");
  return (data ?? []).map(item => ({ id: item.id, tenderId: item.tender_id, bucket: item.bucket_id as PrivateBucket, path: item.document_path, type: item.report_type, filename: item.filename, createdAt: item.created_at }));
}

export async function deleteGeneratedReport(id: string, path: string) {
  const { client, user } = await cloudClient();
  if (!path.startsWith(`${user.id}/`)) throw new Error("This report does not belong to your account.");
  const { error: rowError } = await client.from("generated_reports").delete().eq("id", id).eq("owner_id", user.id);
  if (rowError) throw new Error("Could not delete the report record.");
  await deletePrivateFile("generated-reports", path);
}
