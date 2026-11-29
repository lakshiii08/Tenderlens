import type { EligibilityResult } from "@/types/eligibility";
import { hasSupabaseConfig } from "@/lib/supabase/config";
import { cloudClient } from "@/lib/supabase/browser-data";

export async function saveEligibilityAssessment(tenderId: string, result: EligibilityResult) {
  if (!hasSupabaseConfig()) return;
  const { client, user } = await cloudClient();
  const { data: company, error: companyError } = await client.from("companies").select("id").eq("owner_id", user.id).maybeSingle();
  if (companyError || !company) throw new Error("Save your company profile before saving an eligibility assessment.");
  const { error } = await client.from("eligibility_assessments").insert({ tender_id: tenderId, company_id: company.id, owner_id: user.id, assessment_data: result, eligibility_status: result.overall, suitability_score: result.suitability.score });
  if (error) throw new Error("Could not save the eligibility assessment to your account.");
}

export async function listEligibilityAssessments() {
  if (!hasSupabaseConfig()) return [];
  const { client, user } = await cloudClient();
  const { data, error } = await client.from("eligibility_assessments").select("id, tender_id, assessment_data, eligibility_status, suitability_score, created_at").eq("owner_id", user.id).order("created_at", { ascending: false });
  if (error) throw new Error("Could not load eligibility history.");
  return (data ?? []).map(row => ({ id: row.id, tenderId: row.tender_id, report: row.assessment_data as EligibilityResult, status: row.eligibility_status, score: row.suitability_score, createdAt: row.created_at }));
}
