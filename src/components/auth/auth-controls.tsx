"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { LogOut } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { hasSupabaseConfig } from "@/lib/supabase/config";

export function AuthControls() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  useEffect(() => {
    if (!hasSupabaseConfig()) return;
    void createClient().auth.getUser().then(({ data }) => setEmail(data.user?.email ?? "")).catch(() => setEmail("Account"));
  }, []);
  if (!hasSupabaseConfig()) return null;
  async function logout() {
    await createClient().auth.signOut();
    router.replace("/login"); router.refresh();
  }
  return <div className="flex min-w-0 flex-1 items-center gap-2"><span className="min-w-0 flex-1"><span className="block truncate text-xs font-medium text-neutral-200">{email || "Signed in"}</span><span className="block text-[11px] text-neutral-500">Personal workspace</span></span><button onClick={() => void logout()} aria-label="Log out" title="Log out" className="rounded-lg p-2 text-neutral-500 hover:bg-white/[.05] hover:text-neutral-200"><LogOut size={15}/></button></div>;
}
