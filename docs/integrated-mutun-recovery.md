# Integrated Mutūn and disaster recovery candidate

Status: **draft, not release-approved**. No hosted migration, restore, deployment or merge is part of this change. The original PRs #190, #191, #192 and #193 and draft PR #121 remain separate.

## Baseline and order

Production: 3027ac01d243169a5f0187a3b330229c5e68c47e. PR #190: 840b7adba8a968ff886f3beb8b36da75cf795443. PR #193 (contains #191 and #192): bda83cfb32cff137116a906cb7186f1b78a9314c. Branch integration combines these exact trees without modifying their original migrations. Apply 20261203000000, 20261204050100, 20261204140000, then 20261207000000 on disposable databases only.

## Recovery boundary

Normal privileged draft creation is no longer confused with historical import merely because the function executes as postgres. A private transaction-scoped marker is created only by the validated restore function and removed before success; errors roll it back. No client-set GUC, global trigger disabling, session_replication_role, or new permission to rewrite issued records is used. Historical restore bypasses new live-source/approval/template checks and generated audit/index events only inside this verified path; original provenance, immutable-row guards and scholarly route validation remain. The restore compares incoming issued certificates, snapshots and published verification history exactly. A merge does not delete unrelated data and is not a full replacement.

**Intentional tightening:** authenticated administrator uploads must exactly match a retained private.application_backups snapshot. Arbitrary external payloads cannot open the historical restoration path. To restore an independently verified external archive, an authorized database operator must work in an isolated approved recovery database, use a real existing administrator identity claim, and invoke the same validated function from the database-owner session. Never manufacture identities, copy credentials into a test, or invoke this on production for rehearsal. A fresh export that has not been retained is an operator recovery artifact, not an unrestricted browser import. This needs owner acceptance of the changed operational workflow before release.

## Backup formats

- Legacy v1: exact 27-array manifest, retained unchanged. No invented journal rows; old archives lack the new history and sequence metadata. Partial historical fragments remain retained but are not logical restore inputs.
- v2: same 27 arrays plus matn_template_link_changes, matn_source_recovery_history and _recovery {version:2,next:{route,artwork,display,templateJournal}}. Permanent history keeps original IDs and timestamps; conflicting rows reject instead of overwriting. Sequence floors never decrease. Existing nightly backup invokes full_application_backup, so its next authorized snapshot uses v2 automatically. No existing archive is modified by migration.
- Transient matn_approval_reviews and recovery_execution are excluded from application exports. Successful logical recovery invalidates all receipts in the transaction. For full database recovery explicitly run private.invalidate_recovered_matn_reviews() in the isolated recovered database as operator before enabling traffic. Old receipts are never production cutover evidence.
- Full physical/provider-compatible recovery still must include the complete database, Auth, all permanent private tables, the historical application archive, original sequence states, provider config, independent encrypted offsite storage and Storage contents. Full dump rehearsal in CI uses synthetic data and a local simulated offsite transport, not an actual external store or hosted OAuth recovery.

## Exceptional source reassociation

The certificate edit dialog includes an explicit exceptional review checkbox and reason field. The server verifies the bound draft, issuer scope, actual unavailability, recorded historical source and same-matn replacement. The review compares frozen evidence and new authoritative source; confirming a stale hash is rejected. It records a private immutable history entry, updates only the draft association and deletes the approval receipt. If the original document does not describe the current binding and no prior exceptional journal entry establishes it, the operation stays blocked for individual review. Positional references continue through the normal unique-exact-match procedure. Existing issued certificates cannot enter exceptional recovery.

## Regression and rollback

The new integrated workflow tests the actual four migration files on PostgreSQL 17 and 18, a production-derived synthetic DR schema and actual selected issuance functions. It covers v1 and v2 logical restore, immutable snapshot/verification preservation, original imported provenance, archived templates, both journals, four sequence floors, stale receipt invalidation, unauthorized restore, exceptional reassociation and encrypted full dump. Existing individual workflows are retained. This does not prove complete hosted schema parity or operational acceptance.

Rollback is pre-use only: database/rollback-integrated-mutun-recovery.sql checks for durable new evidence and refuses to remove it. If any v2 archive, journal, receipt or imported provenance exists, use an approved forward repair or full recovery at an appropriate verified point. Never delete data to make a rollback succeed. Reverse order, if authorized and safe: integration rollback, PR #193 rollback, PR #192 rollback, PR #190 rollback. PR #190's exact-body rollback expects its original functions, so integration rollback must restore them first. Rollback re-exposes known integration defects; do not resume issuance or restore until a reviewed compatible candidate is installed.

## Protected release gates

28 original protected fingerprints, 59 existing backups, PR #121, unchanged historical source records and existing certificates. Add the two permanent journal tables to the expanded recovery inventory only after an owner-authorized migration. New transient context table must remain empty outside recovery. No production merge, hosted migrations or deployment. All exact-head CI, independent review, isolated authenticated acceptance, physical PDF review and real offsite recovery remain gates.
