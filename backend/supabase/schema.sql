-- ClauseGuard AI - Phase 2 & Phase 3 Supabase PostgreSQL Schema
-- Run this in Supabase SQL Editor when enabling cloud persistence.
-- Also create a PRIVATE storage bucket matching SUPABASE_STORAGE_BUCKET (default: clauseguard-evidence).

create table if not exists public.tenders (
  id uuid primary key,
  title text not null,
  original_filename text not null,
  storage_path text not null unique,
  storage_provider text not null default 'supabase',
  file_size_bytes bigint not null,
  content_type text not null default 'application/pdf',
  status text not null check (status in ('Uploaded', 'Processing', 'Completed', 'Failed')),
  page_count integer not null default 0,
  extracted_char_count integer not null default 0,
  error_message text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.tender_pages (
  id uuid primary key default gen_random_uuid(),
  tender_id uuid not null references public.tenders(id) on delete cascade,
  page_number integer not null check (page_number >= 1),
  extracted_text text not null default '',
  char_count integer not null default 0,
  created_at timestamptz not null default now(),
  unique (tender_id, page_number)
);

create table if not exists public.tender_analyses (
  id uuid primary key,
  tender_id uuid not null unique references public.tenders(id) on delete cascade,
  status text not null check (status in ('Uploaded', 'Processing', 'Completed', 'Failed')),
  model_name text not null,
  analysis_version text not null,
  overview_json jsonb not null default '{}'::jsonb,
  requirements_json jsonb not null default '[]'::jsonb,
  risks_json jsonb not null default '[]'::jsonb,
  limitations_json jsonb not null default '[]'::jsonb,
  requirement_count integer not null default 0,
  risk_count integer not null default 0,
  error_message text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_tenders_created_at on public.tenders (created_at desc);
create index if not exists idx_tender_pages_tender_id on public.tender_pages (tender_id, page_number);
create index if not exists idx_tender_analyses_tender_id on public.tender_analyses (tender_id);

-- Phase 4: Company Profile, Evidence Vault & Requirement Matching
create table if not exists public.company_profiles (
  id uuid primary key,
  workspace_key text not null unique default 'default',
  legal_name text not null default '',
  business_constitution text not null default '',
  year_of_establishment integer,
  gst_registration_status text not null default '',
  pan_availability_status text not null default '',
  msme_udyam_status text not null default '',
  registered_address text not null default '',
  industry_categories text not null default '',
  supply_experience text not null default '',
  contact_person text not null default '',
  contact_designation text not null default '',
  is_demo_sample boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.evidence_documents (
  id uuid primary key,
  original_filename text not null,
  document_category text not null,
  storage_path text not null unique,
  file_size_bytes bigint not null,
  content_type text not null default 'application/pdf',
  processing_status text not null check (processing_status in ('Uploaded', 'Processing', 'Completed', 'Failed')),
  page_count integer not null default 0,
  extracted_char_count integer not null default 0,
  issue_date text,
  expiry_date text,
  verification_status text not null default 'Pending',
  needs_human_review boolean not null default false,
  error_message text,
  is_demo_sample boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.evidence_pages (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.evidence_documents(id) on delete cascade,
  page_number integer not null check (page_number >= 1),
  extracted_text text not null default '',
  char_count integer not null default 0,
  created_at timestamptz not null default now(),
  unique (document_id, page_number)
);

create table if not exists public.evidence_extracted_facts (
  id uuid primary key,
  document_id uuid not null unique references public.evidence_documents(id) on delete cascade,
  analysis_status text not null check (analysis_status in ('Uploaded', 'Processing', 'Completed', 'Failed')),
  model_name text not null,
  detected_document_type text,
  company_name text,
  registration_details text,
  issue_date text,
  expiry_date text,
  relevant_experience text,
  work_order_value text,
  project_completion_info text,
  facts_json jsonb not null default '[]'::jsonb,
  error_message text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.requirement_matches (
  id uuid primary key,
  tender_id uuid not null unique references public.tenders(id) on delete cascade,
  status text not null check (status in ('Uploaded', 'Processing', 'Completed', 'Failed')),
  model_name text not null,
  summary_json jsonb not null default '{}'::jsonb,
  matches_json jsonb not null default '[]'::jsonb,
  error_message text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Phase 5: Grounded AI Copilot, Bid Readiness Reports & Audit Trail
create table if not exists public.copilot_conversations (
  id uuid primary key,
  tender_id uuid not null unique references public.tenders(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.copilot_messages (
  id uuid primary key,
  conversation_id uuid not null references public.copilot_conversations(id) on delete cascade,
  role text not null check (role in ('user', 'assistant')),
  content text not null,
  source_references_json jsonb not null default '[]'::jsonb,
  confidence text,
  needs_human_review boolean not null default false,
  human_review_reason text,
  model_name text,
  created_at timestamptz not null default now()
);

create table if not exists public.bid_readiness_reports (
  id uuid primary key,
  tender_id uuid not null unique references public.tenders(id) on delete cascade,
  readiness_label text not null,
  readiness_basis text not null,
  report_json jsonb not null,
  model_name text not null,
  generated_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.audit_events (
  id uuid primary key,
  action_type text not null,
  record_id text not null,
  metadata_json jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_audit_events_created_at on public.audit_events (created_at desc);
