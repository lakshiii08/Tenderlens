import { redirect } from "next/navigation";
import { hasSupabaseConfig } from "./config";

export async function requireUser() {
  const { createClient } = await import("./server");
  const supabase = await createClient();
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) redirect("/login");
  return { supabase, user };
}

export async function getApiUser() {
  const { createClient } = await import("./server");
  const supabase = await createClient();
  const { data: { user }, error } = await supabase.auth.getUser();
  return error || !user ? null : { supabase, user };
}

export async function apiAuthFailure() {
  if (!hasSupabaseConfig()) return null;
  try {
    const result = await getApiUser();
    return result ? null : Response.json({ ok: false, error: { code: "unauthorized", message: "Sign in to continue." } }, { status: 401 });
  } catch {
    return Response.json({ ok: false, error: { code: "authentication_unavailable", message: "Your session could not be verified. Sign in again." } }, { status: 401 });
  }
}
