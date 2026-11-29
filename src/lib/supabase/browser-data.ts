import { createClient } from "./client";

export async function cloudClient() {
  const client = createClient();
  const { data: { user }, error } = await client.auth.getUser();
  if (error || !user) throw new Error("Your session has expired. Sign in again to access your saved workspace.");
  return { client, user };
}
