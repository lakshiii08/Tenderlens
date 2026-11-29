create extension if not exists pgcrypto;

create or replace function public.set_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin new.updated_at = now(); return new; end; $$;

create or replace function public.prevent_owner_change()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.owner_id is distinct from old.owner_id then raise exception 'Record ownership cannot be changed'; end if;
  return new;
end; $$;

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
  email text not null default '',
  avatar_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, full_name, email)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'full_name', ''), coalesce(new.email, ''))
  on conflict (id) do update set email = excluded.email;
  return new;
end; $$;
create trigger on_auth_user_created after insert on auth.users for each row execute procedure public.handle_new_user();
create trigger profiles_updated_at before update on public.profiles for each row execute procedure public.set_updated_at();

create table public.companies (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  company_name text not null default '', registration_number text, gstin text, pan text, company_type text,
  incorporation_date date, registered_address text,
  financial_information jsonb not null default '{}'::jsonb,
  experience_information jsonb not null default '{}'::jsonb,
  certifications jsonb not null default '{}'::jsonb,
  technical_capabilities jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  unique(owner_id, id), unique(owner_id), unique(owner_id, registration_number)
);
create index companies_owner_idx on public.companies(owner_id);
create trigger companies_updated_at before update on public.companies for each row execute procedure public.set_updated_at();
create trigger companies_owner_immutable before update on public.companies for each row execute procedure public.prevent_owner_change();

create table public.tenders (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title text not null, tender_reference text, organization text,
  document_path text, extracted_text text not null default '', page_count integer not null default 0 check (page_count >= 0),
  status text not null default 'uploaded' check (status in ('uploaded','analyzed','archived')),
  created_at timestamptz not null default now(), unique(owner_id, id)
);
create index tenders_owner_created_idx on public.tenders(owner_id, created_at desc);
create index tenders_reference_idx on public.tenders(owner_id, tender_reference);
create trigger tenders_owner_immutable before update on public.tenders for each row execute procedure public.prevent_owner_change();

create table public.tender_analyses (
  id uuid primary key default gen_random_uuid(),
  tender_id uuid not null, owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  analysis_data jsonb not null, model_information jsonb not null default '{}'::jsonb, created_at timestamptz not null default now(),
  unique(owner_id, id), unique(owner_id, tender_id), foreign key(owner_id, tender_id) references public.tenders(owner_id, id) on delete cascade
);
create index tender_analyses_owner_tender_idx on public.tender_analyses(owner_id, tender_id, created_at desc);

create table public.eligibility_assessments (
  id uuid primary key default gen_random_uuid(), tender_id uuid not null, company_id uuid not null,
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  assessment_data jsonb not null, eligibility_status text not null, suitability_score numeric(5,2) check (suitability_score between 0 and 100),
  created_at timestamptz not null default now(),
  foreign key(owner_id, tender_id) references public.tenders(owner_id, id) on delete cascade,
  foreign key(owner_id, company_id) references public.companies(owner_id, id) on delete cascade
);
create index eligibility_owner_tender_idx on public.eligibility_assessments(owner_id, tender_id, created_at desc);

create table public.risk_assessments (
  id uuid primary key default gen_random_uuid(), tender_id uuid not null,
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  risk_data jsonb not null, overall_risk_score numeric(5,2) check (overall_risk_score between 0 and 100), created_at timestamptz not null default now(),
  foreign key(owner_id, tender_id) references public.tenders(owner_id, id) on delete cascade
);
create index risk_owner_tender_idx on public.risk_assessments(owner_id, tender_id, created_at desc);

create table public.bid_proposals (
  id uuid primary key default gen_random_uuid(), tender_id uuid not null, company_id uuid not null,
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  proposal_title text not null, proposal_data jsonb not null, status text not null default 'DRAFT',
  current_version integer not null default 1 check (current_version > 0), created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  unique(owner_id, id), foreign key(owner_id, tender_id) references public.tenders(owner_id, id) on delete cascade,
  foreign key(owner_id, company_id) references public.companies(owner_id, id) on delete cascade
);
create index proposals_owner_updated_idx on public.bid_proposals(owner_id, updated_at desc);
create trigger proposals_updated_at before update on public.bid_proposals for each row execute procedure public.set_updated_at();
create trigger proposals_owner_immutable before update on public.bid_proposals for each row execute procedure public.prevent_owner_change();

create table public.proposal_versions (
  id uuid primary key default gen_random_uuid(), proposal_id uuid not null, owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  version_number integer not null check (version_number > 0), proposal_data jsonb not null, created_at timestamptz not null default now(),
  unique(proposal_id, version_number),
  foreign key(owner_id, proposal_id) references public.bid_proposals(owner_id, id) on delete cascade
);
create index proposal_versions_owner_proposal_idx on public.proposal_versions(owner_id, proposal_id, version_number desc);

create table public.generated_reports (
  id uuid primary key default gen_random_uuid(), owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  tender_id uuid not null, bucket_id text not null default 'generated-reports' check (bucket_id in ('generated-reports','bid-proposals')),
  document_path text not null, report_type text not null, filename text not null, created_at timestamptz not null default now(),
  foreign key(owner_id, tender_id) references public.tenders(owner_id, id) on delete cascade
);
create index generated_reports_owner_idx on public.generated_reports(owner_id, created_at desc);

-- The authenticated role receives only row-scoped operations. Ownership defaults come from auth.uid().
alter table public.profiles enable row level security;
alter table public.companies enable row level security;
alter table public.tenders enable row level security;
alter table public.tender_analyses enable row level security;
alter table public.eligibility_assessments enable row level security;
alter table public.risk_assessments enable row level security;
alter table public.bid_proposals enable row level security;
alter table public.proposal_versions enable row level security;
alter table public.generated_reports enable row level security;

grant select, insert, update on public.profiles to authenticated;
grant select, insert, update, delete on public.companies, public.tenders, public.tender_analyses,
  public.eligibility_assessments, public.risk_assessments, public.bid_proposals,
  public.proposal_versions, public.generated_reports to authenticated;

create policy "profiles_select_own" on public.profiles for select to authenticated using (id = (select auth.uid()));
create policy "profiles_insert_own" on public.profiles for insert to authenticated with check (id = (select auth.uid()));
create policy "profiles_update_own" on public.profiles for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));

create policy "companies_own" on public.companies for all to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy "tenders_own" on public.tenders for all to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy "analyses_own" on public.tender_analyses for all to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()) and exists (select 1 from public.tenders t where t.id = tender_id and t.owner_id = (select auth.uid())));
create policy "eligibility_own" on public.eligibility_assessments for all to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()) and exists (select 1 from public.tenders t where t.id = tender_id and t.owner_id = (select auth.uid())) and exists (select 1 from public.companies c where c.id = company_id and c.owner_id = (select auth.uid())));
create policy "risks_own" on public.risk_assessments for all to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()) and exists (select 1 from public.tenders t where t.id = tender_id and t.owner_id = (select auth.uid())));
create policy "proposals_own" on public.bid_proposals for all to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()) and exists (select 1 from public.tenders t where t.id = tender_id and t.owner_id = (select auth.uid())) and exists (select 1 from public.companies c where c.id = company_id and c.owner_id = (select auth.uid())));
create policy "proposal_versions_own" on public.proposal_versions for all to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()) and exists (select 1 from public.bid_proposals p where p.id = proposal_id and p.owner_id = (select auth.uid())));
create policy "generated_reports_own" on public.generated_reports for all to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()) and exists (select 1 from public.tenders t where t.id = tender_id and t.owner_id = (select auth.uid())));

-- Save the parent tender and its analysis in one Postgres transaction.
create or replace function public.save_tender_analysis(
  p_tender_id uuid, p_analysis_id uuid, p_title text, p_tender_reference text,
  p_organization text, p_document_path text, p_extracted_text text,
  p_page_count integer, p_analysis_data jsonb, p_model_information jsonb
) returns void language plpgsql set search_path = '' as $$
begin
  insert into public.tenders(id, owner_id, title, tender_reference, organization, document_path, extracted_text, page_count, status)
  values (p_tender_id, (select auth.uid()), p_title, p_tender_reference, p_organization, p_document_path, p_extracted_text, p_page_count, 'analyzed')
  on conflict (id) do update set title = excluded.title, tender_reference = excluded.tender_reference,
    organization = excluded.organization, document_path = excluded.document_path,
    extracted_text = excluded.extracted_text, page_count = excluded.page_count, status = excluded.status;
  insert into public.tender_analyses(id, tender_id, owner_id, analysis_data, model_information)
  values (p_analysis_id, p_tender_id, (select auth.uid()), p_analysis_data, p_model_information)
  on conflict (owner_id, tender_id) do update set analysis_data = excluded.analysis_data, model_information = excluded.model_information;
end; $$;
grant execute on function public.save_tender_analysis(uuid, uuid, text, text, text, text, text, integer, jsonb, jsonb) to authenticated;

insert into storage.buckets(id, name, public, file_size_limit, allowed_mime_types) values
 ('tender-documents','tender-documents',false,52428800,array['application/pdf']),
 ('company-documents','company-documents',false,52428800,array['application/pdf']),
 ('generated-reports','generated-reports',false,52428800,array['application/pdf']),
 ('bid-proposals','bid-proposals',false,52428800,array['application/pdf'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create policy "private_files_select_own" on storage.objects for select to authenticated using (bucket_id in ('tender-documents','company-documents','generated-reports','bid-proposals') and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "private_files_insert_own" on storage.objects for insert to authenticated with check (bucket_id in ('tender-documents','company-documents','generated-reports','bid-proposals') and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "private_files_update_own" on storage.objects for update to authenticated using (bucket_id in ('tender-documents','company-documents','generated-reports','bid-proposals') and (storage.foldername(name))[1] = (select auth.uid())::text) with check (bucket_id in ('tender-documents','company-documents','generated-reports','bid-proposals') and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "private_files_delete_own" on storage.objects for delete to authenticated using (bucket_id in ('tender-documents','company-documents','generated-reports','bid-proposals') and (storage.foldername(name))[1] = (select auth.uid())::text);
