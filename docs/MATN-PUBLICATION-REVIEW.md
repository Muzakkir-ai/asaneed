# Mutūn publication review recovery

Legacy #119 is recovered selectively against production `094a3a1`. Existing shared template publication gates in certificate creation, preview and finalization, personal overrides, frozen snapshots and request rejection/audit tests are retained. Associated published shared templates are ordered first in the personal editor without replacing explicit choices. The local component fixture checks search, category, staff/admin visibility and template ordering through the current editor interface.

The concurrent-review fixture uses two independent connections to a disposable PostgreSQL service, observes a blocked competing reviewer and verifies exactly one catalog publication and one decision audit. The production function already uses the same request-row lock and pending check; no migration is reapplied. Actual signed-in hosted browser workflows remain separate verification. No production data is written by these tests.
