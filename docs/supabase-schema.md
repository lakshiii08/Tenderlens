# Database schema and access rules

The initial schema is in `supabase/migrations/202611280001_initial_schema.sql`.

| Table | Purpose | Ownership |
| --- | --- | --- |
| `profiles` | Name, email, avatar, timestamps | `id = auth.uid()`; created from the Auth user trigger |
| `companies` | Company registration, financial, experience, certification, and capability data | `owner_id = auth.uid()`; one company profile per owner |
| `tenders` | Tender metadata and extracted page text | `owner_id = auth.uid()` |
| `tender_analyses` | Structured AI analysis and model metadata | Owner and tender must match |
| `eligibility_assessments` | Eligibility result and score | Owner, tender, and company must match |
| `risk_assessments` | Risk result and score | Owner and tender must match |
| `bid_proposals` | Current proposal draft, status, version number | Owner, tender, and company must match |
| `proposal_versions` | Immutable snapshots keyed by proposal and version | Owner must also own the parent proposal |
| `generated_reports` | Private report or bid package object metadata | Owner must own the referenced tender |

AI result and company detail records use JSONB for structured flexible data. Foreign keys cascade when a user, parent tender, company, or proposal is deleted. Owner IDs default to `auth.uid()`, RLS checks them on every operation, and update triggers prevent changing ownership. Parent-child composite foreign keys include `owner_id`, preventing child rows from pointing to another user's parent even if a client submits forged IDs.

RLS is enabled on every application table. Authenticated users receive only policies for rows whose owner matches their JWT subject. The `profiles` table uses its primary key for the same check. Storage uses private buckets and policies that bind the first object path segment to `auth.uid()`.
