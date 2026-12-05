# Qaspa / Rusty Kaspa tree inventory

This is a source-tree snapshot manifest for migration planning. It inventories tracked Git blobs, not directories. It does not classify semantic behavior or prove that a change is safe to port.

- Common base: `3be6630fea6eccc87f9bd3341f498c777317cc72` (historical shared ancestry anchor)
- Upstream head: `68cf8a51ff7c39a82b85d85c85eb818a51c2b6d1` (verified current upstream master at refresh)
- Qaspa head: `66aef64f3830a4b5bdc5431bdf27c54f59c43fca` (verified current Qaspa master at refresh)
- Qaspa delta refresh: old Qaspa snapshot `d32b0316c63b20b87f9bd3341f498c777317cc72` → current master; 3 commits and 3 changed paths.
- Common-base tracked blobs: 1212 (from prior complete snapshot; historical base tree object is no longer fetchable from the current GitHub API endpoint)
- Upstream tracked blobs: 1349
- Qaspa tracked blobs: 3459
- Upstream changed paths: 669 (retained from prior complete tree snapshot; upstream head unchanged)
- Qaspa changed paths: 2475 (prior complete snapshot updated with the three verified post-`d32b0316` path blobs)
- Paths changed on both sides: 141 (prior source review preserved; affected Qaspa blob hashes refreshed)

## Reconciliation documents

- [Full synchronization plan](../RUSTY_KASPA_FULL_SYNC_PLAN.md)
- [Reconciliation addendum](../RUSTY_KASPA_SYNC_RECONCILIATION.md)

PR #20 is a separate paused Qaspa implementation/change source, not an upstream commit set. Its commit/path intake and provisional package routing are specified in reconciliation addendum §18. It is Draft and must not be merged as one bundle or counted in the upstream ancestry ledger.

## Inventory files

- `upstream-changed-paths.tsv`: complete upstream tree delta relative to the historical common base; upstream master remains the same pinned ref.
- `qaspa-changed-paths.tsv`: prior complete Qaspa delta with current blob SHAs refreshed for the 3 commits after the old Qaspa snapshot.
- `overlap-paths.tsv`: prior overlap review with current Qaspa blob SHAs refreshed where those three commits touched reviewed paths.
- `commit-review-ledger.tsv`: 372 historical commits: 172 upstream-side and 200 Qaspa-side. 320 have explicit review status/disposition/evidence; 52 remain unreviewed.
- `non-overlap-source-review.tsv`: separate source-review sidecar for high-risk paths changed on only one side.

Method: recursive Git Trees API snapshots, with `truncated=false` for the fetched current upstream and Qaspa trees. The historical common-base tree object is no longer retrievable through the current API endpoint, so the previously generated complete path deltas are retained and the three verified post-snapshot Qaspa changes are applied using the old Qaspa snapshot and current tree. This limitation is explicit; do not claim a freshly regenerated common-base tree comparison.

Important limitations:
- Blob SHA change means file content changed, not necessarily a merge conflict.
- Same-path overlap is a risk indicator; content may merge cleanly or be semantically incompatible.
- Different-path changes can still interact through APIs, types, dependencies, serialization and consensus.
- Generated/vendor/cache files are included if tracked. Classify them before implementation.
- Rebuild all manifests from a recovered common-base Git bundle or equivalent full clone before a production integration freeze.

## Semantic review progress

All 172 upstream-side ledger rows at the pinned upstream ref now have an explicit disposition. Qaspa-side review remains incomplete: 67 rows across the combined ledger still need source/parent inspection. The overlap-path source review remains at 141 rows with prior evidence preserved.

The six final upstream reviews are:
- pre-Toccata mass cap: defer with activation bundle;
- TN10 startup guard removal: skip as upstream-specific network policy;
- upstream package version bump: skip;
- spin 0.9.8→0.9.9: adapt as a concrete dependency fix;
- MASM `.asm` package include: adapt and verify package archives;
- SECURITY.md: adapt Qaspa private reporting guidance without upstream reward promises.

The first bounded dependency/package trial is now open as [PR #23](https://github.com/qaspa-org/qaspa/pull/23): `spin` 0.9.8→0.9.9 plus MASM archive inclusion. Its exact-HEAD Linux/Windows package workflow and root Rust CI are queued; it is not yet PASS-qualified. This is not a completed migration.
