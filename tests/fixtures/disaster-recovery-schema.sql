-- Disposable recovery fixture: schema-only metadata from production db082bf,
-- extracted 2026-12-03. NO production rows, auth users, hashes or secrets.
-- This intentionally models auth.uid() using synthetic identities, not GoTrue.
-- Only restore/verification-related functions and uniqueness constraints are
-- reproduced; this fixture is not a replacement for a Supabase project backup.
do $$ begin
 if current_database() not in ('asaneed_dr_source','asaneed_dr_target','asaneed_dr_legacy') or current_setting('asaneed.qa_disposable',true) is distinct from 'recovery' then
  raise exception 'Disposable recovery database required';
 end if;
end $$;
set check_function_bodies=off;
create schema private;
create schema auth;
do $$ begin
 if not exists(select 1 from pg_roles where rolname='anon') then create role anon nologin;end if;
 if not exists(select 1 from pg_roles where rolname='authenticated') then create role authenticated nologin;end if;
 if not exists(select 1 from pg_roles where rolname='service_role') then create role service_role nologin;end if;
end $$;
create table auth.users(id uuid primary key, email text not null unique);
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
grant usage on schema auth,private to authenticated,anon;
CREATE OR REPLACE FUNCTION private.matn_key(value text)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO ''
AS $function$select trim(regexp_replace(lower(translate(regexp_replace(normalize(value,NFKC),'[\u064b-\u065f\u0670\u06d6-\u06ed\u0640]','','g'),'أإآٱى٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹','ااااي01234567890123456789')),'\s+',' ','g'));$function$
;
CREATE OR REPLACE FUNCTION public.normalize_arabic(value text)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE PARALLEL SAFE STRICT
 SET search_path TO ''
AS $function$
 select lower(regexp_replace(translate(regexp_replace(normalize(value, NFKC), '[ـً-ٰٟۖ-ۭ]', '', 'g'), 'أإآٱى۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩', 'ااااي01234567890123456789'), '\s+', ' ', 'g'));
$function$
;
create sequence public.builder_book_artwork_number as bigint increment by 1 minvalue 1 maxvalue 9999 start with 2 cache 1 no cycle;
create sequence public.builder_route_number as bigint increment by 1 minvalue 1 maxvalue 9999 start with 1000 cache 1 no cycle;
create sequence public.certificate_display_number_seq as bigint increment by 1 minvalue 1 maxvalue 9007199254740991 start with 1 cache 1 no cycle;
create table private.account_deletions (account_id uuid not null, deleted_by uuid not null, deleted_at timestamp with time zone default now() not null);
create table private.account_setup_invitations (username text not null, display_name text not null, intended_email text, bound_email text, target_role text not null, can_issue boolean default false not null, issuer_id uuid, code_hash text not null, created_by uuid not null, created_at timestamp with time zone default now() not null, expires_at timestamp with time zone not null, consumed_at timestamp with time zone, consumed_by uuid, revoked_at timestamp with time zone);
create table private.annual_certificate_allocations (certificate_id uuid not null, issuer_id uuid not null, year integer not null, serial bigint not null);
create table private.annual_issuer_counters (issuer_id uuid not null, year integer not null, last_number bigint not null);
create table private.application_backups (id uuid default gen_random_uuid() not null, created_at timestamp with time zone default now() not null, purpose text not null, snapshot jsonb not null);
create table private.artwork_refresh_credentials (name text not null, token_hash text not null);
create table private.certificate_number_allocations (certificate_id uuid not null, issuer_id uuid not null, serial bigint not null);
create table private.ijazah_verification_index (registration_number text not null, certificate_id uuid not null, student_name text not null, issuer_name text not null, qiraah_name text not null, riwayah_name text not null, completion_date date not null, published boolean default true not null);
create table private.issuer_certificate_counters (issuer_id uuid not null, last_number bigint not null);
create table private.legacy_records (source_table text not null, source_id text not null, payload jsonb not null, imported_at timestamp with time zone default now() not null);
create table private.ownership_migration_audit (id uuid default gen_random_uuid() not null, account_id uuid not null, backup_id uuid not null, aliases text[] not null, changed_records jsonb not null, assigned_issuers uuid[] not null, created_at timestamp with time zone default now() not null);
create table private.registration_counters (issuer_id uuid not null, completion_year smallint not null, riwayah_code text not null, last_number smallint not null);
create table private.server_login_keys (purpose text not null, key_hash text not null, created_at timestamp with time zone default now() not null);
create table private.verification_lookup_budget (minute bigint not null, client_key text not null, attempts integer not null);
create table private.verification_lookup_capability (singleton boolean default true not null, secret_hash bytea not null);
create table public.accounts (id uuid default gen_random_uuid() not null, auth_user_id uuid, display_name text not null, role text not null, active boolean default false not null, legacy_auth_id text, created_at timestamp with time zone default now() not null, username text, can_issue boolean not null);
create table public.builder_books (id uuid default gen_random_uuid() not null, owner_id uuid not null, title text not null, author_id uuid not null, archived boolean default false not null, artwork_number text);
create table public.builder_chains (id uuid default gen_random_uuid() not null, owner_id uuid not null, book_id uuid not null, book_chain_id uuid, route_code text default lpad((nextval('builder_route_number'::regclass))::text, 4, '0'::text) not null, kind text not null, title text not null, qari_id text default ''::text not null, rawi text default ''::text not null, continuation text default ''::text not null, confirmed boolean default false not null, archived boolean default false not null, revision integer default 1 not null, upper_route_name text default ''::text not null, branch_route_name text default ''::text not null, reading_scope text default 'unspecified'::text not null, continuation_ids uuid[], continuation_override boolean default false);
create table public.builder_nodes (chain_id uuid not null, branch integer not null, "position" integer not null, person_id uuid not null, route_source boolean default false not null, source_level text);
create table public.builder_people (id uuid default gen_random_uuid() not null, owner_id uuid not null, name text not null, search_key text not null, display_name text default ''::text not null, archived boolean default false not null, aliases jsonb default '[]'::jsonb not null);
create table public.builder_person_merges (id uuid default gen_random_uuid() not null, created_at timestamp with time zone default now() not null, actor_id uuid not null, snapshot jsonb not null);
create table public.certificate_snapshots (certificate_id uuid not null, content jsonb not null, created_at timestamp with time zone default now() not null);
create table public.certificate_subjects (code text not null, kind text not null, display_name text not null, name_key text not null, created_at timestamp with time zone default now() not null);
create table public.certificates (id uuid default gen_random_uuid() not null, issuer_id uuid not null, student_id uuid not null, sanad_id uuid, riwayah_code text not null, completion_date date not null, status text default 'draft'::text not null, registration_number text, verification_token text, recipient_account_id uuid, draft jsonb default '{}'::jsonb not null, legacy_id text, created_at timestamp with time zone default now() not null);
create table public.content_audit (id uuid default gen_random_uuid() not null, actor_id uuid not null, action text not null, target_id uuid not null, before_data jsonb, after_data jsonb, created_at timestamp with time zone default now() not null);
create table public.issuer_accounts (issuer_id uuid not null, account_id uuid not null);
create table public.issuers (id uuid default gen_random_uuid() not null, display_name text not null, issuer_code text not null, legacy_id text, print_profile jsonb default '{}'::jsonb not null, created_at timestamp with time zone default now() not null);
create table public.matn_catalog (id uuid default gen_random_uuid() not null, title text not null, title_key text generated always as (private.matn_key(title)) stored, category text not null, author text default ''::text not null, description text default ''::text not null, artwork_number text default ''::text not null, heading jsonb, template_ids uuid[] default '{}'::uuid[] not null, status text default 'draft'::text not null, created_by uuid not null, updated_by uuid not null, created_at timestamp with time zone default now() not null, updated_at timestamp with time zone default now() not null);
create table public.matn_requests (id uuid default gen_random_uuid() not null, account_id uuid not null, title text not null, title_key text generated always as (private.matn_key(title)) stored, category text not null, author text default ''::text not null, reference text default ''::text not null, notes text default ''::text not null, status text default 'pending'::text not null, catalog_id uuid, decision_by uuid, decision_at timestamp with time zone, explanation text default ''::text not null, seen_at timestamp with time zone, created_at timestamp with time zone default now() not null);
create table public.qiraat (id text not null, display_name text not null, legacy_id text);
create table public.riwayat (code text not null, qiraah_id text not null, display_name text not null);
create table public.sanads (id uuid default gen_random_uuid() not null, issuer_id uuid not null, qiraah_id text, title text not null, body jsonb default '{}'::jsonb not null, legacy_id text);
create table public.student_accounts (student_id uuid not null, account_id uuid not null, linked_at timestamp with time zone default now() not null);
create table public.students (id uuid default gen_random_uuid() not null, display_name text not null, search_name text generated always as (normalize_arabic(display_name)) stored, legacy_id text, created_at timestamp with time zone default now() not null);
create table public.workspace_records (kind text not null, id uuid default gen_random_uuid() not null, payload jsonb default '{}'::jsonb not null, created_at timestamp with time zone default now() not null);
alter table private.account_deletions add constraint account_deletions_pkey PRIMARY KEY (account_id);
alter table private.account_setup_invitations add constraint account_setup_invitations_check CHECK (((issuer_id IS NULL) OR (target_role = 'shaykh'::text)));
alter table private.account_setup_invitations add constraint account_setup_invitations_check1 CHECK (((NOT can_issue) OR (target_role = 'shaykh'::text)));
alter table private.account_setup_invitations add constraint account_setup_invitations_code_hash_check CHECK ((code_hash ~ '^[a-f0-9]{64}$'::text));
alter table private.account_setup_invitations add constraint account_setup_invitations_display_name_check CHECK (((length(display_name) >= 1) AND (length(display_name) <= 120)));
alter table private.account_setup_invitations add constraint account_setup_invitations_pkey PRIMARY KEY (username);
alter table private.account_setup_invitations add constraint account_setup_invitations_target_role_check CHECK ((target_role = ANY (ARRAY['shaykh'::text, 'student'::text])));
alter table private.account_setup_invitations add constraint account_setup_invitations_username_check CHECK (((username ~ '^[a-z][a-z0-9_]{2,29}$'::text) AND (username <> ALL (ARRAY['admin'::text, 'administrator'::text, 'system'::text, 'support'::text]))));
alter table private.annual_certificate_allocations add constraint annual_certificate_allocations_issuer_id_year_serial_key UNIQUE (issuer_id, year, serial);
alter table private.annual_certificate_allocations add constraint annual_certificate_allocations_pkey PRIMARY KEY (certificate_id);
alter table private.annual_certificate_allocations add constraint annual_certificate_allocations_serial_check CHECK ((serial > 0));
alter table private.annual_certificate_allocations add constraint annual_certificate_allocations_year_check CHECK (((year >= 1900) AND (year <= 2199)));
alter table private.annual_issuer_counters add constraint annual_issuer_counters_last_number_check CHECK ((last_number > 0));
alter table private.annual_issuer_counters add constraint annual_issuer_counters_pkey PRIMARY KEY (issuer_id, year);
alter table private.annual_issuer_counters add constraint annual_issuer_counters_year_check CHECK (((year >= 1900) AND (year <= 2199)));
alter table private.application_backups add constraint application_backups_pkey PRIMARY KEY (id);
alter table private.artwork_refresh_credentials add constraint artwork_refresh_credentials_pkey PRIMARY KEY (name);
alter table private.artwork_refresh_credentials add constraint artwork_refresh_credentials_token_hash_check CHECK ((length(token_hash) = 64));
alter table private.certificate_number_allocations add constraint certificate_number_allocations_issuer_id_serial_key UNIQUE (issuer_id, serial);
alter table private.certificate_number_allocations add constraint certificate_number_allocations_pkey PRIMARY KEY (certificate_id);
alter table private.certificate_number_allocations add constraint certificate_number_allocations_serial_check CHECK ((serial > 0));
alter table private.ijazah_verification_index add constraint ijazah_verification_index_certificate_id_key UNIQUE (certificate_id);
alter table private.ijazah_verification_index add constraint ijazah_verification_index_pkey PRIMARY KEY (registration_number);
alter table private.ijazah_verification_index add constraint ijazah_verification_index_registration_number_check CHECK ((registration_number ~ '^[0-9]{4}-[0-9]{4,21}$'::text));
alter table private.issuer_certificate_counters add constraint issuer_certificate_counters_last_number_check CHECK ((last_number > 0));
alter table private.issuer_certificate_counters add constraint issuer_certificate_counters_pkey PRIMARY KEY (issuer_id);
alter table private.legacy_records add constraint legacy_records_pkey PRIMARY KEY (source_table, source_id);
alter table private.ownership_migration_audit add constraint ownership_migration_audit_pkey PRIMARY KEY (id);
alter table private.registration_counters add constraint registration_counters_completion_year_check CHECK (((completion_year >= 1900) AND (completion_year <= 2199)));
alter table private.registration_counters add constraint registration_counters_last_number_check CHECK (((last_number >= 1) AND (last_number <= 99)));
alter table private.registration_counters add constraint registration_counters_pkey PRIMARY KEY (issuer_id, completion_year, riwayah_code);
alter table private.server_login_keys add constraint server_login_keys_pkey PRIMARY KEY (purpose);
alter table private.verification_lookup_budget add constraint verification_lookup_budget_attempts_check CHECK ((attempts >= 0));
alter table private.verification_lookup_budget add constraint verification_lookup_budget_pkey PRIMARY KEY (minute, client_key);
alter table private.verification_lookup_capability add constraint verification_lookup_capability_pkey PRIMARY KEY (singleton);
alter table private.verification_lookup_capability add constraint verification_lookup_capability_secret_hash_check CHECK ((octet_length(secret_hash) = 32));
alter table private.verification_lookup_capability add constraint verification_lookup_capability_singleton_check CHECK (singleton);
alter table public.accounts add constraint accounts_auth_user_id_key UNIQUE (auth_user_id);
alter table public.accounts add constraint accounts_legacy_auth_id_key UNIQUE (legacy_auth_id);
alter table public.accounts add constraint accounts_pkey PRIMARY KEY (id);
alter table public.accounts add constraint accounts_role_check CHECK ((role = ANY (ARRAY['admin'::text, 'shaykh'::text, 'student'::text])));
alter table public.accounts add constraint accounts_username_check CHECK (((username IS NULL) OR (username ~ '^[a-z][a-z0-9_]{2,29}$'::text)));
alter table public.accounts add constraint accounts_username_key UNIQUE (username);
alter table public.builder_books add constraint builder_books_artwork_number_check CHECK ((artwork_number ~ '^[0-9]{2,4}$'::text));
alter table public.builder_books add constraint builder_books_artwork_number_key UNIQUE (artwork_number);
alter table public.builder_books add constraint builder_books_pkey PRIMARY KEY (id);
alter table public.builder_books add constraint builder_books_title_check CHECK (((length(title) >= 2) AND (length(title) <= 250)));
alter table public.builder_chains add constraint builder_chains_branch_route_name_check CHECK ((length(branch_route_name) <= 250));
alter table public.builder_chains add constraint builder_chains_check CHECK ((((kind = 'book'::text) AND (book_chain_id IS NULL)) OR ((kind = 'route'::text) AND (book_chain_id IS NOT NULL))));
alter table public.builder_chains add constraint builder_chains_kind_check CHECK ((kind = ANY (ARRAY['book'::text, 'route'::text])));
alter table public.builder_chains add constraint builder_chains_pkey PRIMARY KEY (id);
alter table public.builder_chains add constraint builder_chains_reading_scope_check CHECK ((reading_scope = ANY (ARRAY['unspecified'::text, 'sughra'::text, 'kubra'::text])));
alter table public.builder_chains add constraint builder_chains_route_code_key UNIQUE (route_code);
alter table public.builder_chains add constraint builder_chains_title_check CHECK (((length(title) >= 2) AND (length(title) <= 250)));
alter table public.builder_chains add constraint builder_chains_upper_route_name_check CHECK ((length(upper_route_name) <= 250));
alter table public.builder_nodes add constraint builder_nodes_branch_check CHECK (((branch >= 0) AND (branch <= 99)));
alter table public.builder_nodes add constraint builder_nodes_pkey PRIMARY KEY (chain_id, branch, "position");
alter table public.builder_nodes add constraint builder_nodes_position_check CHECK ((("position" >= 0) AND ("position" <= 499)));
alter table public.builder_nodes add constraint builder_nodes_source_level_check CHECK ((source_level = ANY (ARRAY['upper'::text, 'branch'::text])));
alter table public.builder_nodes add constraint builder_source_level_requires_role CHECK (((source_level IS NULL) OR route_source));
alter table public.builder_people add constraint builder_people_aliases_array CHECK (((jsonb_typeof(aliases) = 'array'::text) AND (jsonb_array_length(aliases) <= 100)));
alter table public.builder_people add constraint builder_people_name_check CHECK (((length(name) >= 2) AND (length(name) <= 250)));
alter table public.builder_people add constraint builder_people_owner_id_search_key_key UNIQUE (owner_id, search_key);
alter table public.builder_people add constraint builder_people_pkey PRIMARY KEY (id);
alter table public.builder_person_merges add constraint builder_person_merges_pkey PRIMARY KEY (id);
alter table public.certificate_snapshots add constraint certificate_snapshots_pkey PRIMARY KEY (certificate_id);
alter table public.certificate_subjects add constraint certificate_subjects_check CHECK ((((kind = 'riwayah'::text) AND (((code)::integer >= 1) AND ((code)::integer <= 20))) OR ((kind = 'matn'::text) AND (((code)::integer >= 21) AND ((code)::integer <= 99)))));
alter table public.certificate_subjects add constraint certificate_subjects_code_check CHECK ((code ~ '^[0-9]{2}$'::text));
alter table public.certificate_subjects add constraint certificate_subjects_display_name_check CHECK (((length(btrim(display_name)) >= 1) AND (length(btrim(display_name)) <= 200)));
alter table public.certificate_subjects add constraint certificate_subjects_kind_check CHECK ((kind = ANY (ARRAY['riwayah'::text, 'matn'::text])));
alter table public.certificate_subjects add constraint certificate_subjects_kind_name_key_key UNIQUE (kind, name_key);
alter table public.certificate_subjects add constraint certificate_subjects_pkey PRIMARY KEY (code);
alter table public.certificates add constraint certificates_check CHECK (((status <> 'finalized'::text) OR ((registration_number IS NOT NULL) AND (length(verification_token) >= 32))));
alter table public.certificates add constraint certificates_legacy_id_key UNIQUE (legacy_id);
alter table public.certificates add constraint certificates_pkey PRIMARY KEY (id);
alter table public.certificates add constraint certificates_registration_number_check CHECK ((registration_number ~ '^[0-9]{4}-[0-9]{4,21}$'::text));
alter table public.certificates add constraint certificates_registration_number_key UNIQUE (registration_number);
alter table public.certificates add constraint certificates_status_check CHECK ((status = ANY (ARRAY['draft'::text, 'finalized'::text])));
alter table public.certificates add constraint certificates_verification_token_key UNIQUE (verification_token);
alter table public.content_audit add constraint content_audit_pkey PRIMARY KEY (id);
alter table public.issuer_accounts add constraint issuer_accounts_pkey PRIMARY KEY (issuer_id, account_id);
alter table public.issuers add constraint issuers_issuer_code_check CHECK (((issuer_code ~ '^[0-9]{2}$'::text) AND (issuer_code <> '00'::text)));
alter table public.issuers add constraint issuers_issuer_code_key UNIQUE (issuer_code);
alter table public.issuers add constraint issuers_legacy_id_key UNIQUE (legacy_id);
alter table public.issuers add constraint issuers_pkey PRIMARY KEY (id);
alter table public.matn_catalog add constraint matn_catalog_artwork_number_check CHECK (((artwork_number = ''::text) OR (artwork_number ~ '^[0-9]{2,4}$'::text)));
alter table public.matn_catalog add constraint matn_catalog_author_check CHECK ((length(author) <= 250));
alter table public.matn_catalog add constraint matn_catalog_category_check CHECK ((category = ANY (ARRAY['التجويد'::text, 'القراءات'::text, 'الحديث'::text, 'الفقه'::text, 'العقيدة'::text, 'اللغة العربية'::text, 'أخرى'::text])));
alter table public.matn_catalog add constraint matn_catalog_description_check CHECK ((length(description) <= 5000));
alter table public.matn_catalog add constraint matn_catalog_pkey PRIMARY KEY (id);
alter table public.matn_catalog add constraint matn_catalog_status_check CHECK ((status = ANY (ARRAY['draft'::text, 'published'::text])));
alter table public.matn_catalog add constraint matn_catalog_title_check CHECK (((length(TRIM(BOTH FROM title)) >= 2) AND (length(TRIM(BOTH FROM title)) <= 200)));
alter table public.matn_requests add constraint matn_requests_author_check CHECK ((length(author) <= 250));
alter table public.matn_requests add constraint matn_requests_category_check CHECK ((category = ANY (ARRAY['التجويد'::text, 'القراءات'::text, 'الحديث'::text, 'الفقه'::text, 'العقيدة'::text, 'اللغة العربية'::text, 'أخرى'::text])));
alter table public.matn_requests add constraint matn_requests_check CHECK ((((status = 'pending'::text) AND (decision_by IS NULL) AND (decision_at IS NULL) AND (catalog_id IS NULL)) OR ((status = 'approved'::text) AND (decision_by IS NOT NULL) AND (decision_at IS NOT NULL) AND (catalog_id IS NOT NULL)) OR ((status = 'rejected'::text) AND (decision_by IS NOT NULL) AND (decision_at IS NOT NULL) AND (length(TRIM(BOTH FROM explanation)) > 0))));
alter table public.matn_requests add constraint matn_requests_notes_check CHECK ((length(notes) <= 5000));
alter table public.matn_requests add constraint matn_requests_pkey PRIMARY KEY (id);
alter table public.matn_requests add constraint matn_requests_reference_check CHECK ((length(reference) <= 2000));
alter table public.matn_requests add constraint matn_requests_status_check CHECK ((status = ANY (ARRAY['pending'::text, 'approved'::text, 'rejected'::text])));
alter table public.matn_requests add constraint matn_requests_title_check CHECK (((length(TRIM(BOTH FROM title)) >= 2) AND (length(TRIM(BOTH FROM title)) <= 200)));
alter table public.qiraat add constraint qiraat_legacy_id_key UNIQUE (legacy_id);
alter table public.qiraat add constraint qiraat_pkey PRIMARY KEY (id);
alter table public.riwayat add constraint riwayat_code_check CHECK ((code ~ '^[0-9]{2}$'::text));
alter table public.riwayat add constraint riwayat_pkey PRIMARY KEY (code);
alter table public.sanads add constraint sanads_id_issuer_unique UNIQUE (id, issuer_id);
alter table public.sanads add constraint sanads_legacy_id_key UNIQUE (legacy_id);
alter table public.sanads add constraint sanads_pkey PRIMARY KEY (id);
alter table public.student_accounts add constraint student_accounts_pkey PRIMARY KEY (student_id);
alter table public.students add constraint students_display_name_check CHECK ((length(TRIM(BOTH FROM display_name)) > 0));
alter table public.students add constraint students_legacy_id_key UNIQUE (legacy_id);
alter table public.students add constraint students_pkey PRIMARY KEY (id);
alter table public.workspace_records add constraint workspace_records_kind_check CHECK ((kind = ANY (ARRAY['sanadSections'::text, 'ijazahHoldings'::text, 'sanadPrintStyles'::text, 'preparedIjazahs'::text, 'certificateSnapshots'::text, 'sanadSectionVersions'::text, 'shaykhPrintProfiles'::text, 'riwayahPrintColors'::text, 'assetSources'::text, 'mutoonHoldings'::text, 'mutoonTextTemplates'::text, 'additionalShaykhExtensions'::text, 'additionalShaykhReadingSanads'::text, 'asaneed'::text])));
alter table public.workspace_records add constraint workspace_records_pkey PRIMARY KEY (kind, id);
alter table private.account_deletions add constraint account_deletions_account_id_fkey FOREIGN KEY (account_id) REFERENCES accounts(id) ON DELETE RESTRICT;
alter table private.account_deletions add constraint account_deletions_deleted_by_fkey FOREIGN KEY (deleted_by) REFERENCES accounts(id) ON DELETE RESTRICT;
alter table private.account_setup_invitations add constraint account_setup_invitations_consumed_by_fkey FOREIGN KEY (consumed_by) REFERENCES accounts(id);
alter table private.account_setup_invitations add constraint account_setup_invitations_created_by_fkey FOREIGN KEY (created_by) REFERENCES accounts(id);
alter table private.account_setup_invitations add constraint account_setup_invitations_issuer_id_fkey FOREIGN KEY (issuer_id) REFERENCES issuers(id) ON DELETE RESTRICT;
alter table private.annual_certificate_allocations add constraint annual_certificate_allocations_issuer_id_fkey FOREIGN KEY (issuer_id) REFERENCES issuers(id);
alter table private.annual_issuer_counters add constraint annual_issuer_counters_issuer_id_fkey FOREIGN KEY (issuer_id) REFERENCES issuers(id);
alter table private.certificate_number_allocations add constraint certificate_number_allocations_issuer_id_fkey FOREIGN KEY (issuer_id) REFERENCES issuers(id);
alter table private.ijazah_verification_index add constraint ijazah_verification_index_certificate_id_fkey FOREIGN KEY (certificate_id) REFERENCES certificates(id);
alter table private.issuer_certificate_counters add constraint issuer_certificate_counters_issuer_id_fkey FOREIGN KEY (issuer_id) REFERENCES issuers(id);
alter table private.ownership_migration_audit add constraint ownership_migration_audit_account_id_fkey FOREIGN KEY (account_id) REFERENCES accounts(id);
alter table private.ownership_migration_audit add constraint ownership_migration_audit_backup_id_fkey FOREIGN KEY (backup_id) REFERENCES private.application_backups(id);
alter table private.registration_counters add constraint registration_counters_issuer_id_fkey FOREIGN KEY (issuer_id) REFERENCES issuers(id);
alter table private.registration_counters add constraint registration_counters_riwayah_code_fkey FOREIGN KEY (riwayah_code) REFERENCES riwayat(code);
alter table public.accounts add constraint accounts_auth_user_id_fkey FOREIGN KEY (auth_user_id) REFERENCES auth.users(id) ON DELETE RESTRICT;
alter table public.builder_books add constraint builder_books_author_id_fkey FOREIGN KEY (author_id) REFERENCES builder_people(id);
alter table public.builder_books add constraint builder_books_owner_id_fkey FOREIGN KEY (owner_id) REFERENCES accounts(id);
alter table public.builder_chains add constraint builder_chains_book_chain_id_fkey FOREIGN KEY (book_chain_id) REFERENCES builder_chains(id);
alter table public.builder_chains add constraint builder_chains_book_id_fkey FOREIGN KEY (book_id) REFERENCES builder_books(id);
alter table public.builder_chains add constraint builder_chains_owner_id_fkey FOREIGN KEY (owner_id) REFERENCES accounts(id);
alter table public.builder_nodes add constraint builder_nodes_chain_id_fkey FOREIGN KEY (chain_id) REFERENCES builder_chains(id) ON DELETE CASCADE;
alter table public.builder_nodes add constraint builder_nodes_person_id_fkey FOREIGN KEY (person_id) REFERENCES builder_people(id);
alter table public.builder_people add constraint builder_people_owner_id_fkey FOREIGN KEY (owner_id) REFERENCES accounts(id);
alter table public.builder_person_merges add constraint builder_person_merges_actor_id_fkey FOREIGN KEY (actor_id) REFERENCES accounts(id);
alter table public.certificate_snapshots add constraint certificate_snapshots_certificate_id_fkey FOREIGN KEY (certificate_id) REFERENCES certificates(id) ON DELETE RESTRICT;
alter table public.certificates add constraint certificate_sanad_issuer_fk FOREIGN KEY (sanad_id, issuer_id) REFERENCES sanads(id, issuer_id);
alter table public.certificates add constraint certificates_issuer_id_fkey FOREIGN KEY (issuer_id) REFERENCES issuers(id);
alter table public.certificates add constraint certificates_recipient_account_id_fkey FOREIGN KEY (recipient_account_id) REFERENCES accounts(id);
alter table public.certificates add constraint certificates_sanad_id_fkey FOREIGN KEY (sanad_id) REFERENCES sanads(id) ON DELETE RESTRICT;
alter table public.certificates add constraint certificates_student_id_fkey FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE RESTRICT;
alter table public.certificates add constraint certificates_subject_code_fkey FOREIGN KEY (riwayah_code) REFERENCES certificate_subjects(code);
alter table public.content_audit add constraint content_audit_actor_id_fkey FOREIGN KEY (actor_id) REFERENCES accounts(id);
alter table public.issuer_accounts add constraint issuer_accounts_account_id_fkey FOREIGN KEY (account_id) REFERENCES accounts(id) ON DELETE RESTRICT;
alter table public.issuer_accounts add constraint issuer_accounts_issuer_id_fkey FOREIGN KEY (issuer_id) REFERENCES issuers(id) ON DELETE RESTRICT;
alter table public.matn_catalog add constraint matn_catalog_created_by_fkey FOREIGN KEY (created_by) REFERENCES accounts(id);
alter table public.matn_catalog add constraint matn_catalog_updated_by_fkey FOREIGN KEY (updated_by) REFERENCES accounts(id);
alter table public.matn_requests add constraint matn_requests_account_id_fkey FOREIGN KEY (account_id) REFERENCES accounts(id);
alter table public.matn_requests add constraint matn_requests_catalog_id_fkey FOREIGN KEY (catalog_id) REFERENCES matn_catalog(id);
alter table public.matn_requests add constraint matn_requests_decision_by_fkey FOREIGN KEY (decision_by) REFERENCES accounts(id);
alter table public.riwayat add constraint riwayat_qiraah_id_fkey FOREIGN KEY (qiraah_id) REFERENCES qiraat(id);
alter table public.sanads add constraint sanads_issuer_id_fkey FOREIGN KEY (issuer_id) REFERENCES issuers(id);
alter table public.sanads add constraint sanads_qiraah_id_fkey FOREIGN KEY (qiraah_id) REFERENCES qiraat(id);
alter table public.student_accounts add constraint student_accounts_account_id_fkey FOREIGN KEY (account_id) REFERENCES accounts(id) ON DELETE RESTRICT;
alter table public.student_accounts add constraint student_accounts_student_id_fkey FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE RESTRICT;
CREATE UNIQUE INDEX matn_requests_active ON public.matn_requests USING btree (account_id, title_key) WHERE (status = 'pending'::text);
CREATE UNIQUE INDEX personal_matn_catalog_once ON public.workspace_records USING btree (((payload ->> 'ownerId'::text)), ((payload ->> 'catalogId'::text))) WHERE ((kind = 'mutoonHoldings'::text) AND (payload ? 'catalogId'::text));
CREATE OR REPLACE FUNCTION private.allocate_certificate_display_number()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare existing_number text; assigned bigint; editor jsonb;
begin
 -- A restore runs as postgres. Preserve historical JSON exactly and only raise the sequence floor.
 if current_user='postgres' then
   existing_number:=coalesce(new.draft->'editor'->>'shahadaNumber',new.draft->'source'->>'shahadaNumber',new.draft->'source'->>'Certificate Number');
   if existing_number ~ '^[1-9][0-9]*$' then
     if existing_number::numeric>=9007199254740991 then raise exception 'Certificate display number outside supported range';end if;
     perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('certificate-display-number-v1',0));
     select last_value into assigned from public.certificate_display_number_seq;
     if existing_number::bigint>=assigned then perform pg_catalog.setval('public.certificate_display_number_seq'::regclass,existing_number::bigint,true);end if;
   end if;
   return new;
 end if;
 if tg_op='UPDATE' then
   if coalesce(new.draft->'editor'->>'shahadaNumber',new.draft->'source'->>'shahadaNumber',new.draft->'source'->>'Certificate Number') is distinct from coalesce(old.draft->'editor'->>'shahadaNumber',old.draft->'source'->>'shahadaNumber',old.draft->'source'->>'Certificate Number') then
     raise exception 'Existing certificate display numbers cannot be changed' using errcode='22023';
   end if;
   return new;
 end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('certificate-display-number-v1',0));
 assigned:=pg_catalog.nextval('public.certificate_display_number_seq'::regclass);
 editor:=case when jsonb_typeof(new.draft->'editor')='object' then new.draft->'editor' else '{}'::jsonb end;
 new.draft:=coalesce(new.draft,'{}'::jsonb)||jsonb_build_object('editor',editor||jsonb_build_object('shahadaNumber',assigned));
 return new;
end $function$
;
CREATE OR REPLACE FUNCTION private.assert_builder_continuation(route builder_chains)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare kinds text[]; n integer;
begin
 if route.continuation_ids is null then return;end if;
 select array_agg(payload->'continuation'->>'kind'),count(*) into kinds,n from public.workspace_records where kind='sanadSections' and id=any(route.continuation_ids) and coalesce(payload->>'ownerId','')='' and payload->'continuation'->>'status'='approved' and payload->'continuation'->>'qariId'=route.qari_id and (payload->'continuation'->>'kind'<>'rawi' or payload->'continuation'->>'rawi'=route.rawi);
 if cardinality(route.continuation_ids)<>3 or n<>3 or not kinds @> array['rawi','qari','prophet'] then raise exception 'Approved continuation unavailable';end if;
end $function$
;
CREATE OR REPLACE FUNCTION private.assert_kubra_continuation_sources(route jsonb, ids uuid[])
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare part record; source jsonb; selection jsonb; rawi_source uuid; original text; suffix text; role_clause text; endpoint uuid; found integer; marker constant text := 'صاحب الرواية'; branches jsonb; rawi_text text; qari_text text; prophet_text text; composed text;
begin
 if cardinality(ids) is distinct from 3 then raise exception 'Select three continuation segments'; end if;
 for part in select id,payload from public.workspace_records where kind='sanadSections' and id=any(ids) for share loop
  if part.payload->'continuation'->>'version' is distinct from '1' then raise exception 'Kubra continuation version unavailable';end if;
  selection:=part.payload->'sourceSelection';
  if jsonb_typeof(selection) is distinct from 'object' then raise exception 'Kubra continuation requires exact source evidence'; end if;
  select payload into source from public.workspace_records where kind='sanadSections' and id=(selection->>'id')::uuid and coalesce(payload->>'ownerId','')='' and payload->'continuation' is null for share;
  original:=source->>'body';
  if original is null or part.payload->>'sourceBody' is distinct from original
    or private.sanad_utf16_selection(original,(selection->>'start')::integer,(selection->>'end')::integer) is distinct from part.payload->>'body'
  then raise exception 'Kubra source changed; review again'; end if;
  if part.payload->'continuation'->>'kind'='qari' then qari_text:=part.payload->>'body'; elsif part.payload->'continuation'->>'kind'='prophet' then prophet_text:=part.payload->>'body';end if;
  if part.payload->'continuation'->>'kind'='rawi' then
   rawi_text:=part.payload->>'body';
   rawi_source:=(selection->>'id')::uuid;
   if public.normalize_arabic(source->>'title') is distinct from public.normalize_arabic('CHAIN:'||(route->>'qari_id')||':'||(route->>'rawi')) then raise exception 'Kubra rawi source mismatch'; end if;
   if (select count(*) from public.workspace_records w where w.kind='sanadSections' and coalesce(w.payload->>'ownerId','')='' and w.payload->'continuation' is null and public.normalize_arabic(w.payload->>'title')=public.normalize_arabic(source->>'title'))<>1 then raise exception 'Ambiguous Kubra source'; end if;
   if strpos(original,marker)=0 or strpos(substr(original,strpos(original,marker)+length(marker)),marker)>0 then raise exception 'Kubra rawi boundary unavailable'; end if;
   suffix:=regexp_replace(substr(original,strpos(original,marker)+length(marker)),'^[[:space:]،,؛.]+','');
   if suffix !~ '^عن[[:space:]]' or strpos(suffix,'صاحب القراءة')=0 or regexp_replace(part.payload->>'body','^[[:space:]،,؛.]+','') is distinct from suffix then raise exception 'Kubra selection must be the exact post-rawi suffix'; end if;
   role_clause:=trim(public.normalize_arabic(substring(left(original,strpos(original,marker)-1) from '[^،]+$')));
   role_clause:=trim(regexp_replace(role_clause,'^عن[[:space:]]+(الامام[[:space:]]+|امام (المدينة|البصرة|الكوفة|مكة)[[:space:]]+)?',''));
   select count(*),(array_agg(p.id))[1] into found,endpoint from public.builder_people p where not p.archived and (trim(public.normalize_arabic(p.name))=role_clause or exists(select 1 from jsonb_array_elements(coalesce(p.aliases,'[]'::jsonb)) a where trim(public.normalize_arabic(a->>'name'))=role_clause));
   if found<>1 then raise exception 'Kubra rawi identity unavailable'; end if;
   branches:=route->'branches';
   if jsonb_typeof(branches) is distinct from 'array' or jsonb_array_length(branches)=0 or exists(select 1 from jsonb_array_elements(branches) b where jsonb_typeof(b) is distinct from 'array' or (b->-1->>'person_id') is distinct from endpoint::text) then raise exception 'Kubra rawi endpoint mismatch'; end if;
  end if;
 end loop;
 if rawi_source is null or qari_text is null or prophet_text is null then raise exception 'Kubra rawi source required'; end if;
 -- Match composeSanadSegments punctuation while retaining exact selected source bodies.
 rawi_text:=regexp_replace(rawi_text,'^[،,.؛;[:space:]]+','');
 qari_text:=regexp_replace(qari_text,'^[،,.؛;[:space:]]+','');
 prophet_text:=regexp_replace(regexp_replace(prophet_text,'^[،,.؛;[:space:]]+',''),'[[:space:]]+$','');
 composed:=regexp_replace(rawi_text,'[.،؛[:space:]]+$','')||'، '||regexp_replace(qari_text,'[.،؛[:space:]]+$','')||'. '||prophet_text;
 composed:=regexp_replace(composed,'ا[ً-ٰٟ]*ل[ً-ٰٟ]*ل[ً-ٰٟ]*ه[ً-ٰٟ]*(?![[:alpha:]ً-ٰٟ])','الله','g');
 composed:=regexp_replace(composed,'(ص[ً-ٰٟ]*ا[ً-ٰٟ]*ح[ً-ٰٟ]*ب[ً-ٰٟ]*[[:space:]]+ا[ً-ٰٟ]*ل[ً-ٰٟ]*ق[ً-ٰٟ]*ر[ً-ٰٟ]*ا[ً-ٰٟ]*ء[ً-ٰٟ]*ة[ً-ٰٟ]*)[ \t]*[.۔]+','\1','g');
 composed:=regexp_replace(composed,'([.۔])[[:space:]]*[،,]+[[:space:]]*','\1 ','g');
 composed:=regexp_replace(composed,'[،,][[:space:]]*([.۔])','\1','g');
 composed:=regexp_replace(composed,'([،,])[[:space:]]*[،,]+','\1','g');
 if route->>'continuation' is distinct from composed then raise exception 'Kubra continuation text must match selected exact sources';end if;
 return rawi_source;
end $function$
;
CREATE OR REPLACE FUNCTION private.assign_book_artwork_number()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare n text;
begin
if tg_op='UPDATE' then
 if new.artwork_number is distinct from old.artwork_number then raise exception 'Artwork number is permanent';end if;
elsif new.artwork_number is null or current_user='authenticated' then
 n:=nextval('public.builder_book_artwork_number')::text;
 new.artwork_number:=lpad(n,greatest(2,length(n)),'0');
end if;
return new;
end $function$
;
CREATE OR REPLACE FUNCTION private.audit_shared_matn_template()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare actor uuid; before_payload jsonb; after_payload jsonb;
begin
 if tg_op <> 'INSERT' and old.kind='mutoonTextTemplates'
    and coalesce(old.payload->>'ownerId','')='' then
  before_payload := old.payload;
 end if;
 if tg_op <> 'DELETE' and new.kind='mutoonTextTemplates'
    and coalesce(new.payload->>'ownerId','')='' then
  after_payload := new.payload;
 end if;
 if (before_payload is not null or after_payload is not null)
    and before_payload is distinct from after_payload and auth.uid() is not null then
  select id into actor from public.accounts
   where auth_user_id=auth.uid() and active and role='admin';
  if actor is null then raise exception 'Administrator required' using errcode='42501'; end if;
  insert into public.content_audit(actor_id,action,target_id,before_data,after_data)
   values(actor,'shared_matn_template_'||lower(tg_op),coalesce(new.id,old.id),before_payload,after_payload);
 end if;
 return null;
end;
$function$
;
CREATE OR REPLACE FUNCTION private.certificate_display_number_value(value jsonb)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO ''
AS $function$
 select coalesce(value->'editor'->>'shahadaNumber',value->'source'->>'shahadaNumber',value->'source'->>'Certificate Number')
$function$
;
CREATE OR REPLACE FUNCTION private.full_application_backup()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
 if not private.is_admin() then raise exception 'Administrator required' using errcode='42501'; end if;
 return jsonb_build_object('matn_catalog',coalesce((select jsonb_agg(to_jsonb(t)) from public.matn_catalog t),'[]'),'matn_requests',coalesce((select jsonb_agg(to_jsonb(t)) from public.matn_requests t),'[]'),'content_audit',coalesce((select jsonb_agg(to_jsonb(t)) from public.content_audit t),'[]'))||jsonb_build_object('certificate_subjects',coalesce((select jsonb_agg(to_jsonb(t)) from public.certificate_subjects t),'[]'),'annual_issuer_counters',coalesce((select jsonb_agg(to_jsonb(t)) from private.annual_issuer_counters t),'[]'),'annual_certificate_allocations',coalesce((select jsonb_agg(to_jsonb(t)) from private.annual_certificate_allocations t),'[]'),'builder_person_merges',coalesce((select jsonb_agg(to_jsonb(t)) from public.builder_person_merges t),'[]'),'issuer_certificate_counters',coalesce((select jsonb_agg(to_jsonb(t)) from private.issuer_certificate_counters t),'[]'),'certificate_number_allocations',coalesce((select jsonb_agg(to_jsonb(t)) from private.certificate_number_allocations t),'[]'),'builder_people',coalesce((select jsonb_agg(to_jsonb(t)) from public.builder_people t),'[]'),'builder_books',coalesce((select jsonb_agg(to_jsonb(t)) from public.builder_books t),'[]'),'builder_chains',coalesce((select jsonb_agg(to_jsonb(t)) from public.builder_chains t),'[]'),'builder_nodes',coalesce((select jsonb_agg(to_jsonb(t)) from public.builder_nodes t),'[]'),'student_accounts',coalesce((select jsonb_agg(to_jsonb(t)) from public.student_accounts t),'[]'),
 'accounts',coalesce((select jsonb_agg(to_jsonb(t)) from public.accounts t),'[]'),
 'issuers',coalesce((select jsonb_agg(to_jsonb(t)) from public.issuers t),'[]'),
 'issuer_accounts',coalesce((select jsonb_agg(to_jsonb(t)) from public.issuer_accounts t),'[]'),
 'students',coalesce((select jsonb_agg(to_jsonb(t)) from public.students t),'[]'),
 'qiraat',coalesce((select jsonb_agg(to_jsonb(t)) from public.qiraat t),'[]'),
 'riwayat',coalesce((select jsonb_agg(to_jsonb(t)) from public.riwayat t),'[]'),
 'sanads',coalesce((select jsonb_agg(to_jsonb(t)) from public.sanads t),'[]'),
 'certificates',coalesce((select jsonb_agg(to_jsonb(t)) from public.certificates t),'[]'),
 'certificate_snapshots',coalesce((select jsonb_agg(to_jsonb(t)) from public.certificate_snapshots t),'[]'),
 'workspace_records',coalesce((select jsonb_agg(to_jsonb(t)) from public.workspace_records t),'[]'),
 'registration_counters',coalesce((select jsonb_agg(to_jsonb(t)) from private.registration_counters t),'[]'),
 'legacy_records',coalesce((select jsonb_agg(to_jsonb(t)) from private.legacy_records t),'[]'),
 'verification_index',coalesce((select jsonb_agg(to_jsonb(t)) from private.ijazah_verification_index t),'[]'));
end; $function$
;
CREATE OR REPLACE FUNCTION private.guard_certificate_number_lookup(p_number text, p_client_key text, p_capability text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
 window_minute bigint := floor(extract(epoch from transaction_timestamp()) / 60)::bigint;
 total integer;
 accepted integer;
begin
 if p_capability is null or p_capability !~ '^[a-f0-9]{64}$' or not exists (
  select 1 from private.verification_lookup_capability
  where secret_hash = sha256(convert_to(p_capability, 'UTF8'))
 ) then
  raise exception 'Number lookup denied' using errcode = '42501';
 end if;
 if p_client_key is null or p_client_key !~ '^[a-f0-9]{64}$'
    or p_number is null or p_number !~ '^[0-9]{4}-[0-9]{4,21}$' then
  raise exception 'Invalid lookup input' using errcode = '22023';
 end if;

 -- Serialize admission across application instances. Client denials do not spend the shared budget.
 insert into private.verification_lookup_budget values (window_minute, 'global', 0)
 on conflict do nothing;
 select attempts into strict total from private.verification_lookup_budget
 where minute = window_minute and client_key = 'global' for update;
 if total >= 60 then
  return jsonb_build_object('status', 'rate_limited');
 end if;

 insert into private.verification_lookup_budget as budget values (window_minute, p_client_key, 1)
 on conflict (minute, client_key) do update set attempts = budget.attempts + 1
 where budget.attempts < 10 returning attempts into accepted;
 if accepted is null then
  return jsonb_build_object('status', 'rate_limited');
 end if;

 update private.verification_lookup_budget set attempts = attempts + 1
 where minute = window_minute and client_key = 'global';
 return private.verify_ijazah_number(p_number);
end;
$function$
;
CREATE OR REPLACE FUNCTION private.index_finalized_ijazah()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
 insert into private.ijazah_verification_index(registration_number,certificate_id,student_name,issuer_name,qiraah_name,riwayah_name,completion_date)
 select new.registration_number,new.id,s.display_name,i.display_name,
 case when subject.kind='matn' then 'المتون العلمية' else q.display_name end,
 case when subject.kind='matn' then subject.display_name else r.display_name end,new.completion_date
 from public.students s join public.issuers i on i.id=new.issuer_id
 join public.certificate_subjects subject on subject.code=new.riwayah_code
 left join public.riwayat r on r.code=new.riwayah_code left join public.qiraat q on q.id=r.qiraah_id
 where s.id=new.student_id;
 return new;
end $function$
;
CREATE OR REPLACE FUNCTION private.is_admin()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 select auth.uid() is not null and exists (
 select 1 from public.accounts where auth_user_id = (select auth.uid()) and active and role = 'admin');
$function$
;
CREATE OR REPLACE FUNCTION private.issuance_capability_default()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$begin
 if tg_op='INSERT' then
  new.can_issue:=case when new.role='student' then false else coalesce(new.can_issue,new.role='shaykh') end;
 elsif new.role is distinct from old.role then if new.role='student' then new.can_issue:=false;elsif new.role='shaykh' then new.can_issue:=true;end if;end if;return new;end;$function$
;
CREATE OR REPLACE FUNCTION private.keep_deleted_account_inactive()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
 if (new.active or new.role='admin') and exists(select 1 from private.account_deletions where account_id=new.id) then raise exception 'Restore the deleted account first' using errcode='42501'; end if;
 return new;
end; $function$
;
CREATE OR REPLACE FUNCTION private.protect_final_certificate()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
 if old.status = 'finalized' then raise exception 'Finalized certificates are immutable'; end if;
 if tg_op = 'DELETE' then return old; end if;
 if new.status = 'finalized' and not exists(select 1 from public.certificate_snapshots where certificate_id = new.id) then
 raise exception 'A finalized certificate requires a snapshot'; end if;
 return new;
end;
$function$
;
CREATE OR REPLACE FUNCTION private.protect_snapshot()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin raise exception 'Certificate snapshots are immutable'; end;
$function$
;
CREATE OR REPLACE FUNCTION private.reserve_setup_username()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
 if new.username is null then return new;end if;
 perform pg_advisory_xact_lock(hashtextextended(new.username,5171613));
 if exists(select 1 from private.account_setup_invitations where username=new.username and consumed_at is null and revoked_at is null and expires_at>now()) then raise exception 'Username is reserved for account setup' using errcode='23505';end if;
 return new;
end $function$
;
CREATE OR REPLACE FUNCTION private.sanad_utf16_selection(value text, first_offset integer, last_offset integer)
 RETURNS text
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO ''
AS $function$
declare pos integer:=0; c text; width integer; result text:=''; boundaries integer:=0;
begin
 if first_offset<0 or last_offset<=first_offset then raise exception 'Invalid selection';end if;
 for i in 1..length(value) loop
 c:=substr(value,i,1);width:=case when ascii(c)>65535 then 2 else 1 end;
 if pos=first_offset then boundaries:=boundaries+1;end if;
 if pos>=first_offset and pos<last_offset then result:=result||c;end if;
 pos:=pos+width;
 if pos=last_offset then boundaries:=boundaries+1;end if;
 end loop;
 if boundaries<>2 then raise exception 'Invalid UTF16 selection boundary';end if;
 return result;
end $function$
;
CREATE OR REPLACE FUNCTION private.validate_builder_links()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
 if tg_table_name='builder_books' then
 if not exists(select 1 from public.builder_people where id=new.author_id and not archived) then raise exception 'Author unavailable';end if;
 elsif tg_table_name='builder_chains' then
 if not exists(select 1 from public.builder_books where id=new.book_id and (not archived or new.archived)) then raise exception 'Book unavailable';end if;
 if new.kind='route' and not exists(select 1 from public.builder_chains where id=new.book_chain_id and kind='book' and book_id=new.book_id and (not archived or new.archived)) then raise exception 'Book chain unavailable';end if;
 end if;
 return new;
end; $function$
;
CREATE OR REPLACE FUNCTION private.validate_unified_builder()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare branches jsonb;
begin
 if tg_op='UPDATE' then
  if old.kind='route' and old.reading_scope='kubra' and new.reading_scope is distinct from old.reading_scope then raise exception 'Change Kubra reading scope in a separately reviewed correction';end if;
  if old.kind='route' and old.reading_scope='kubra' and old.continuation_ids is not null and new.continuation_ids is null then raise exception 'Preserve the selected Kubra continuation';end if;
  if old.kind='route' and old.reading_scope='kubra' and old.confirmed and old.continuation_ids is null and length(old.continuation)>0 then
   if new.kind is distinct from old.kind or new.reading_scope is distinct from old.reading_scope or new.qari_id is distinct from old.qari_id or new.rawi is distinct from old.rawi or new.book_id is distinct from old.book_id or new.book_chain_id is distinct from old.book_chain_id or new.continuation is distinct from old.continuation or new.continuation_ids is distinct from old.continuation_ids or new.continuation_override is distinct from old.continuation_override or new.confirmed is distinct from old.confirmed then raise exception 'Preserve confirmed legacy Kubra continuation';end if;
   return new;
  end if;
  if old.kind='route' and old.reading_scope is distinct from new.reading_scope and (old.reading_scope='kubra' or new.reading_scope='kubra') and (old.continuation_ids is not null or new.continuation_ids is not null or length(old.continuation)>0 or length(new.continuation)>0) then raise exception 'Review reading scope separately before linking continuation';end if;
 end if;
 if new.kind='route' and not new.archived then
  if new.reading_scope='kubra' and new.continuation_ids is not null then
   perform private.assert_builder_continuation(new);
   if new.continuation_override then raise exception 'Explicit Kubra source required';end if;
   select jsonb_agg(nodes order by branch) into branches from (select branch,jsonb_agg(jsonb_build_object('person_id',person_id) order by position) nodes from public.builder_nodes where chain_id=new.id group by branch) b;
   perform private.assert_kubra_continuation_sources(to_jsonb(new)||jsonb_build_object('branches',branches),new.continuation_ids);
  elsif new.reading_scope='kubra' and (new.confirmed or length(new.continuation)>0 or new.continuation_override) then raise exception 'Explicit Kubra source required';
  elsif new.confirmed then
   if new.continuation_ids is null and (not coalesce(new.continuation_override,false) or length(new.continuation)<80) then raise exception 'Approved continuation or reviewed override required';end if;
   perform private.assert_builder_continuation(new);
  end if;
 end if;
 return new;
end $function$
;
CREATE OR REPLACE FUNCTION private.verify_certificate_token(token text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare result jsonb;
begin
 if token is null or token !~ '^[0-9a-f-]{32,64}$' then return jsonb_build_object('verified',false,'certificate',null);end if;
 select jsonb_build_object('certificateNumber',0,'registrationNumber',v.registration_number,'studentName',v.student_name,'issuerName',v.issuer_name,
 'reading',case when subject.kind='matn' then 'إجازة في '||v.riwayah_name else v.riwayah_name||' عن '||v.qiraah_name end,
 'completionDate',v.completion_date,'publishedAt',s.created_at) into result
 from public.certificates c join private.ijazah_verification_index v on v.certificate_id=c.id
 join public.certificate_snapshots s on s.certificate_id=c.id
 join public.certificate_subjects subject on subject.code=c.riwayah_code
 where c.verification_token=token and c.status='finalized' and v.published;
 return jsonb_build_object('verified',result is not null,'certificate',result);
end $function$
;
CREATE OR REPLACE FUNCTION private.verify_ijazah_number(p_number text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare certificate jsonb;
begin
 if p_number is null or p_number !~ '^[0-9]{4}-[0-9]{4,21}$' then
  raise exception 'Invalid registration number' using errcode = '22023';
 end if;

 select jsonb_build_object(
  'registration_number', v.registration_number, 'student_name', v.student_name,
  'issuer_name', v.issuer_name, 'qiraah_name', v.qiraah_name,
  'riwayah_name', v.riwayah_name, 'completion_date', v.completion_date
 ) into certificate
 from private.ijazah_verification_index v
 where v.registration_number = p_number and v.published;

 if certificate is not null then
  return jsonb_build_object('status', 'verified', 'certificate', certificate);
 end if;
 if exists (select 1 from private.ijazah_verification_index where published) then
  return jsonb_build_object('status', 'not_found');
 end if;
 return jsonb_build_object('status', 'preparing');
end;
$function$
;
CREATE OR REPLACE FUNCTION public.full_application_backup()
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$ select private.full_application_backup(); $function$
;
CREATE OR REPLACE FUNCTION public.lookup_certificate_number(p_number text, p_client_key text, p_capability text)
 RETURNS jsonb
 LANGUAGE sql
 SET search_path TO ''
AS $function$
 select private.guard_certificate_number_lookup(p_number, p_client_key, p_capability);
$function$
;
CREATE OR REPLACE FUNCTION public.verify_certificate_token(token text)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$ select private.verify_certificate_token(token); $function$
;
CREATE TRIGGER issuance_capability_default BEFORE INSERT OR UPDATE OF role ON public.accounts FOR EACH ROW EXECUTE FUNCTION private.issuance_capability_default();
CREATE TRIGGER keep_deleted_account_inactive BEFORE UPDATE ON public.accounts FOR EACH ROW EXECUTE FUNCTION private.keep_deleted_account_inactive();
CREATE TRIGGER reserve_setup_username BEFORE INSERT OR UPDATE OF username ON public.accounts FOR EACH ROW EXECUTE FUNCTION private.reserve_setup_username();
CREATE TRIGGER builder_book_artwork_number BEFORE INSERT OR UPDATE ON public.builder_books FOR EACH ROW EXECUTE FUNCTION private.assign_book_artwork_number();
CREATE TRIGGER builder_book_links BEFORE INSERT OR UPDATE ON public.builder_books FOR EACH ROW EXECUTE FUNCTION private.validate_builder_links();
CREATE TRIGGER builder_chain_links BEFORE INSERT OR UPDATE ON public.builder_chains FOR EACH ROW EXECUTE FUNCTION private.validate_builder_links();
CREATE TRIGGER unified_builder_validation BEFORE INSERT OR UPDATE ON public.builder_chains FOR EACH ROW EXECUTE FUNCTION private.validate_unified_builder();
CREATE TRIGGER protect_snapshot BEFORE DELETE OR UPDATE ON public.certificate_snapshots FOR EACH ROW EXECUTE FUNCTION private.protect_snapshot();
CREATE TRIGGER allocate_certificate_display_number BEFORE INSERT OR UPDATE OF draft ON public.certificates FOR EACH ROW EXECUTE FUNCTION private.allocate_certificate_display_number();
CREATE TRIGGER index_finalized_ijazah AFTER INSERT OR UPDATE OF status ON public.certificates FOR EACH ROW WHEN ((new.status = 'finalized'::text)) EXECUTE FUNCTION private.index_finalized_ijazah();
CREATE TRIGGER protect_final_certificate BEFORE DELETE OR UPDATE ON public.certificates FOR EACH ROW EXECUTE FUNCTION private.protect_final_certificate();
CREATE TRIGGER audit_shared_matn_template AFTER INSERT OR DELETE OR UPDATE ON public.workspace_records FOR EACH ROW EXECUTE FUNCTION private.audit_shared_matn_template();

-- Restricted fixture RPC access; no production credentials or policies copied.
revoke all on all functions in schema private from public,anon,authenticated,service_role;
revoke all on function public.full_application_backup() from public,anon,authenticated,service_role;
grant execute on function public.full_application_backup(),private.full_application_backup() to authenticated;
revoke all on function public.verify_certificate_token(text),public.lookup_certificate_number(text,text,text) from public,anon,authenticated,service_role;
grant execute on function public.verify_certificate_token(text),private.verify_certificate_token(text) to anon,authenticated;
grant execute on function public.lookup_certificate_number(text,text,text),private.guard_certificate_number_lookup(text,text,text) to anon;
set check_function_bodies=on;
