# PR #190 guarded migration procedure

Status: preparation only. No automatic deployment or database mutation is authorized. This change replaces two existing functions and adds two internal helpers, not application data. It is independent of PR #189. Preserve PR #121 as draft.

## Preflight (read-only)

1. Verify the exact approved PR head and integration base, completed CI on PostgreSQL 16 and 17, full regression results, actual hosted PostgreSQL major, and migration history. Confirm production deployment remains the expected commit and the prior READY rollback deployment is retained.
2. Recompute the owner-approved 28-table sorted-row checksum ledger. For each table use count(*) and md5(coalesce(string_agg(md5(to_jsonb(r)::text), '' order by md5(to_jsonb(r)::text)), '')). Abort on unapproved changes. A scheduled backup may increase the archive count: prove the original subset fingerprint is unchanged, verify the new snapshot against its corresponding 27-table data state, obtain owner approval for the new archive fingerprint. Never remove the new backup to make a checksum match.
3. Confirm exact existing restore and display allocator definitions against the reviewed pre-migration definitions retained in ops/recovery/rollback-pr190.sql. Compare pg_proc.prosrc, language, owner, security mode, search_path and execute ACLs. Confirm the helpers do not already exist, the public wrapper is unchanged, and the migration version is absent. Record migration history and sequence last_value/is_called for all three sequences; do not call nextval or setval during verification. Confirm ownership and increment/cache=1. Capture staging fingerprints separately; staging is not the production recovery target.
4. Verify all full-format backup manifests and Auth UUID links, and retain historical partial snapshots. Confirm no active restore or migration session and no write workload that would race with the baseline checks. Require an approved maintenance window and a tested independent encrypted backup and real Auth recovery pathway for operational disaster-recovery release. The synthetic transport test is not that evidence.
5. Stop on any discrepancy. Obtain explicit migration authorization. Do not infer authorization from CI success.

## Guarded application

Use the official Supabase migration workflow against the explicitly verified project only. Apply the exact committed file supabase/migrations/20261203000000_disaster_recovery_integrity.sql in a transaction, with short lock timeout and bounded statement timeout. No application restore RPC, backup pruning, sequence changes, Auth edits or scholarly changes are part of applying this migration. If a prerequisite changes, stop instead of running a different script. Do not apply to existing staging without separate authorization. Record the actual applied SQL and migration version.

Afterward verify both new helper functions have no execute grants for PUBLIC, anon, authenticated or service_role, that the existing restore wrapper and internal function retain their preflight grants and admin check, and that normal certificate allocation behavior is unchanged. Recompute all approved fingerprints and sequence states, and verify all original backup IDs and staged records are intact. Compare the full schema change against the reviewed four-function scope. Do not exercise a real restore in production; use disposable synthetic data only.

## Rollback

The exact previous restore and certificate display function definitions are retained in ops/recovery/rollback-pr190.sql. This operator-only file checks the current candidate function bodies, uses a transaction and bounded lock/statement timeouts, restores previous bodies with CREATE OR REPLACE, and drops only the two new helper functions (no CASCADE). It rejects an unexpected function version. The forward and reverse schema changes are tested on populated disposable databases with all 36 fixture tables and three sequence states compared.

If the forward migration fails before commit, rely on transaction rollback; do not run the reverse script. If a committed migration must be reversed, freeze writes, verify the actual installed function bodies and migration history, and obtain operator approval. Execute the reviewed rollback SQL once through the approved database operator channel. Recheck data fingerprints, sequence states, function definitions and ACLs. Do not manually delete migration history; record the reversal through an approved compensating migration if needed, with the migration history reconciled before further deployment. Do not reset historical sequences, overwrite user records, restore older application data or weaken scholarly validation. Reversal restores the old known recovery limitations, so suspend application restoration until a corrected migration is approved. Retain all original backup evidence and deployment rollback candidates.

## Evidence limits

The matrix verifies upstream PostgreSQL 16 and 17, not a live Supabase 17.11 instance or every hosted extension. Full operational recovery still requires actual provider restore/authentication tests and independent encrypted storage readback. A passing test does not authorize a production deployment or imply these external gates passed.
