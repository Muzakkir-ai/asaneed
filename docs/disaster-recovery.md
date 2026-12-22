# Asaneed disaster recovery runbook

**Status:** Candidate procedure. It is not permission to restore, deploy, export sensitive production records or create a billable cloud resource. PR #121 and every historical backup remain retained.

## Distinguish the two recovery paths

- **Application merge/import:** current logical backup has exactly 27 arrays. It does not include the backup archive itself, Auth users, infrastructure state or project configuration. The admin-only merge operation validates schema and typed primary keys, rejects missing Auth identity UUIDs, protects issued certificates/snapshots and narrator merge audit rows, restores new structured routes in dependency order, and raises sequence floors transactionally. It does not delete unrelated rows or promise a byte-identical replacement of an already populated database. It rejects missing grandfathered Kubra routes that cannot meet today's confirmation validator. Do not edit or weaken scholarly validation to import them.
- **Full database disaster recovery:** use the provider's supported restore-to-new-project feature or documented database migration procedure, followed by an independent comparison. This is the recovery path for historical confirmed chains, the entire backup archive, Auth identity UUIDs, all database schemas/roles/constraints and all additional private tables. Do not invoke the application's import on a live production database as a substitute for this process.

The protected 28-table ledger includes the 27 application tables and private.application_backups. It is not a complete inventory of infrastructure state. Separately account for private.account_deletions, private.account_setup_invitations, private.artwork_refresh_credentials, private.ownership_migration_audit, private.server_login_keys, private.verification_lookup_budget and private.verification_lookup_capability. The latter credential and rate-limit tables are sensitive infrastructure data: preserve encrypted evidence, reprovision credentials when required and expire or reset transient rate-limit state only under an explicitly documented recovery change. Include Auth and storage inventory, grants, migrations, extensions, functions, triggers and sequence state. The application archive must not recursively snapshot itself.

## Before an incident

1. Retain the nightly application backups and do not delete partial historical fragments. Validate manifests, row counts, checksums and timestamps. Never overwrite the protected ledger with an unapproved measurement.
2. Record the current production Git SHA, Vercel deployment and rollback candidate, migration versions, database major version, sequence states, Auth account-link counts, storage inventory and all database schema inventories. Record provider/region and configuration identifiers, not secrets.
3. Verify managed database backup/PITR availability and recovery-point retention in Supabase Dashboard > Database > Backups. If a backup is only a pre-correction snapshot, a later approved change must be recovered from subsequent evidence or a newer full backup. Do not label the older snapshot current.
4. Establish a separately administered, access-controlled, encrypted, versioned/immutable offsite destination; use least-privilege backup writer and separate recovery-reader permissions. Keep decryption keys in a separately controlled vault and maintain recovery access for authorized operators. Do not use Git history, pull requests, CI artifacts, public links or this conversation as backup storage. Record storage receipt, encrypted SHA-256, recovery point, manifest fingerprint and periodic readback result. No production archive or credentials should leave the approved security boundary without explicit approval.
5. Suggested operational target: daily full offsite copies, monthly restore drill and a documented owner-approved retention policy. Actual RPO/RTO must be measured; do not promise untested targets. Never prune existing historical backups as part of a drill.

## Full backup and offsite verification

Follow Supabase's supported backup and migration instructions for the project's plan and database major version:

- https://supabase.com/docs/guides/platform/backups
- https://supabase.com/docs/guides/platform/clone-project
- https://supabase.com/docs/guides/platform/migrating-within-supabase/backup-restore
- https://supabase.com/kb/troubleshooting/migrating-auth-users-between-projects

Prefer a read-only export from a fixed, approved recovery point or isolated provider clone so database data, schema, roles and sequences are mutually consistent. The default Supabase CLI schema dump alone is not enough; follow the provider's role/data export and Auth/Storage customization guidance. Managed database backups do not contain Storage object contents or every project setting. Export existing Storage objects separately if present, and keep encrypted configuration inventory for Auth providers, redirects, network restrictions, Edge Functions, scheduled jobs, project keys and Vercel bindings. Store secret values only in the approved vault, not the runbook.

For a portable PostgreSQL custom-format dump of an approved disposable clone, use matching PostgreSQL tools, a local protected connection profile (no credentials in command-line arguments), and a restrictive workspace. Example operator-only outline, with all paths and connection settings pre-provisioned:

```sh
umask 077
pg_dump --format=custom --no-owner --file=database.dump
gpg --batch --pinentry-mode loopback --passphrase-file "$RECOVERY_KEY_FILE" \
  --cipher-algo AES256 --s2k-digest-algo SHA512 \
  --output database.dump.gpg --symmetric database.dump
sha256sum database.dump.gpg > database.dump.gpg.sha256
```

The connection profile must point to the approved clone; validate project identity and backup point before dumping. This portable dump is not a replacement for the provider-specific role/managed-schema procedure. Upload only the encrypted archive and permitted manifest to the approved independent store. Retrieve a separate copy, verify its encrypted digest, decrypt in a private disposable workspace, verify integrity and run a restore. Keep the key out of the archive and storage credentials. Reject bad keys or truncated/corrupt archives; never use partial decryption output. Remove plaintext working copies using the approved encrypted-workspace disposal process.

## Recovery execution

1. Freeze production writes if a real incident requires it; retain all currently available records, backups and release evidence. Do not overwrite current staging or production. Recover into a fresh, separately named project or disposable database, with outbound email, invitations, jobs, callbacks and public traffic disabled until explicitly reviewed.
2. Verify the selected backup point and compare its 28-table ledger (including archive) against the ledger for that exact point. Use the canonical sorted-row PostgreSQL fingerprint, not JSON object ordering. A backup older than the approved production ledger requires a separately verified replay plan. Compare all additional private tables, Auth UUIDs/links, sequences and storage inventory, not only the 28 protected tables.
3. Restore the database using the provider's supported new-project or migration workflow. Preserve original Auth UUIDs and application links. Do not manufacture or reassign auth.users records in an application import. Verify accounts against restored Auth identities, force fresh sessions on a new signing key, configure Google/OAuth redirect URLs, and test real administrator, issuer, student and anonymous boundaries using approved test accounts. Restore roles and RLS; reset custom role passwords where required. Do not copy production signing or service credentials into ordinary staging.
4. Reprovision project-scoped API/verification/artwork/login credentials securely, checking that public variables are publishable keys only and capability hashes match. Restore credential and invitation history without exposing code hashes; revoke or expire pending invitations/sessions if required by recovery policy. Configure cron jobs only once. Do not point preview or production aliases at the new project until verification passes.
5. Verify sanad graph topology, branches, confirmed source associations, personal prefixes and immutable original text. Check every narrator merge audit row. Verify certificate snapshots, unique registration numbers, historical QR/token links, guarded lookup and budgets, and three sequence next values. A sequence may legitimately be ahead of rows because numbers must not be reused. No unreviewed scholarly correction or reissuance is permitted.
6. Verify exact protected checksums and expected additional infrastructure state, log discrepancies, test authenticated runtime isolation, record measured restore duration and effective recovery point. Require explicit owner acceptance before production cutover; retain old deployment and original database for rollback. Never automatically promote a recovery project or restore onto the source.

## Regression and limitations

Run the dedicated Disaster recovery regression workflow. It creates three fresh PostgreSQL databases in a disposable service container, uses schema-only metadata plus synthetic data, exercises the actual application recovery migration and compares all 27 logical tables. It tests rejected manifests/duplicates, missing Auth identities, immutable certificate/snapshot and narrator history conflicts, restored structured route dependencies, and rollback safety for all three sequences. It separately encrypts a synthetic PostgreSQL dump, retrieves/decrypts it, rejects wrong keys and truncated ciphertext, restores it into a third empty database, compares 36 fixture tables (35 application/infrastructure tables plus a mock Auth users table), three sequence states, 54 synthetic backup rows, legacy confirmed Kubra history, and historical verification. The local transport directory models offsite retrieval; no external cloud store is configured by this test. The mock Auth table is not a real Supabase Auth/GoTrue login. The fixture reproduces selected database functions, constraints and triggers, not all provider extensions, policies or infrastructure settings. Live provider cloning, independent encrypted storage receipt/readback, actual Auth sign-in and production cutover remain mandatory operational gates; do not claim they passed from synthetic CI alone.

No production or staging migrations, restore operations, data exports or backup retention changes are authorized by this PR. Preserve PR #121 and the 54 existing production backups.
