# Mutūn source management

## Multiple holdings and certificate source review

Personal holdings keep their workspace record UUID. The old unique owner/catalog index prevented a second sanad, and the catalog editor selected the first row after save. The new index supports the same lookup with multiple records. The editor uses the returned record ID. Additional-shaykh holdings keep their UUIDs in the existing extension JSON. A duplicate gets a fresh UUID. No normalization, backfill or production reconciliation is required.

New Matn drafts resolve the selected source under the issuer, then create the student (if needed), sanad, draft and number reservation in one transaction. The SHA-256 revision includes the holding, issuer profile, published catalog and available template records. The snapshot trigger rechecks the revision within finalization. Draft comparison and confirmation use the certificate draft JSON. Opening a preview does not write a source link. The editor lets the issuer compare the old and proposed texts before explicitly confirming. A historical positional/name-only link requires exactly one issuer-scoped candidate with matching original text and catalog or title. Unstructured records require individual review. Finalized certificates use the stored snapshot.

The rollback script is database/rollback-mutun-holding-associations.sql. Run it only on an authorized disposable copy. It recreates the original unique index first. If duplicate owner/catalog pairs exist, the transaction fails without deleting or merging any holdings. At that point rollback to the old cardinality needs an owner decision. No live migration or rollback is part of this PR.

Synthetic before/after screenshots of the additional-shaykh holding component at 390 and 1280 px in both themes are in docs/mutun-source-review. They cover the management surface. They do not constitute hosted acceptance. Received Matn import and standalone reusable-template management remain separate follow-up work. Exercise profile-to-draft selection, explicit historical comparison, mobile Arabic typography, saved formatting and physical PDF output during owner acceptance.
