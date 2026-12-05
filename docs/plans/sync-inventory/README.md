# Qaspa / Rusty Kaspa tree inventory

This is a source-tree snapshot manifest for migration planning. It inventories tracked Git blobs, not directories. It does not by itself prove semantic compatibility or safe porting.

- Historical common-base anchor: `3be6630fea6eccc87c906b632f3cd1ec2152907a`
- Upstream master: `68cf8a51ff7c39a82b85d85c85eb818a51c2b6d1`
- Qaspa master: `66aef64f3830a4b5bdc5431bdf27c54f59c43fca`
- Previous Qaspa snapshot: `d32b0316c63b20b87f9bd3341f498c777317cc72`
- Current tracked blobs: upstream 1349; Qaspa 3459
- Original complete delta snapshot: upstream 669 paths; Qaspa 2,475 paths; 141 overlaps.
- Qaspa commits after previous snapshot: 3, touching 3 paths. Current Qaspa blob SHAs for these paths have been refreshed in the Qaspa and overlap manifests.

## Reconciliation documents

- [Full synchronization plan](../RUSTY_KASPA_FULL_SYNC_PLAN.md)
- [Reconciliation addendum](../RUSTY_KASPA_SYNC_RECONCILIATION.md)

PR #20 is a separate paused Qaspa implementation/change source, not an upstream commit set. Its intake and provisional package routing are specified in reconciliation addendum §18.

## Inventory files

- `upstream-changed-paths.tsv`: prior complete upstream delta relative to the common base; upstream head remains pinned.
- `qaspa-changed-paths.tsv`: prior complete Qaspa delta with post-snapshot Qaspa blob SHAs refreshed.
- `overlap-paths.tsv`: prior overlap review with post-snapshot Qaspa blob SHAs refreshed.
- `commit-review-ledger.tsv`: 372 historical commits (172 upstream-side, 200 Qaspa-side); 372 have explicit review status/disposition/evidence, 0 remain unreviewed.
- `non-overlap-source-review.tsv`: separate source review of high-risk paths changed on only one side.

Method: current upstream and Qaspa recursive Git Trees API responses were non-truncated. The historical common-base tree object is no longer retrievable through the current GitHub API endpoint. Therefore the previous complete path deltas are retained, and the three verified Qaspa post-snapshot commits are applied to the Qaspa/overlap manifests using the previous Qaspa snapshot and current tree. This is explicitly not a fresh common-base tree rebuild.

Limitations:
- Blob SHA changes do not prove textual conflicts.
- Same-path overlap does not prove semantic incompatibility.
- Different-path changes can interact through APIs, types, serialization and consensus.
- Rebuild all manifests from a recovered common-base Git bundle/full clone before implementation freeze.

## Semantic review progress

All 172 upstream-side ledger rows at the pinned upstream ref now have explicit dispositions. Qaspa-side commit-level review is complete for the pinned 200 Qaspa-side rows. This does not mean every cross-path dependency or runtime behavior is integration-qualified; those remain covered by the package/dependency plan and staged E2E gates. The overlap ledger retains 141 previously reviewed paths.

The final six upstream reviews:
- pre-Toccata standard-mass activation window: defer as a coherent activation bundle;
- TN10 daemon guard removal: skip as upstream-specific network policy;
- upstream package version bump: skip;
- spin 0.9.8→0.9.9: adapt dependency fix;
- MASM `.asm` package include: adapt and verify package archives;
- SECURITY.md: adapt Qaspa private reporting guidance without upstream reward promises.

This is not yet a completed migration. First implementation trial: a bounded non-consensus package slice (spin dependency + MASM package include), with workspace checks, package archive verification and Windows MSVC build.


## Repeatable refresh tool

Use `scripts/upstream-sync/refresh_inventory.py` to rebuild commit ancestry and path manifests from pinned Git refs. It preserves human decisions by SHA/path and marks newly discovered changes REVIEW_REQUIRED. The `Upstream Sync Inventory` workflow runs the tool with `--check --verify-path-manifests` and uploads a reproducible artifact. See [tool usage](../../../scripts/upstream-sync/README.md).


## Final review status

- Unique commit rows: 372 (172 upstream-side + 200 Qaspa-side).
- Reviewed with explicit status/disposition/evidence/reviewer marker: 372/372.
- Unreviewed commit rows: 0.
- Reviewed path overlaps: 141.
- First implementation trial: PR #23, Draft, exact-HEAD CI pending.
- Repeatable refresh: scripts/upstream-sync/refresh_inventory.py; CI must pass before this snapshot is considered mechanically verified.


**Review independence:** the reviewer marker records the source-review pass performed while preparing this ledger. It is not an independent human APPROVED review and does not satisfy branch protection or authorize merge. The PR remains Draft until exact-HEAD CI and the required independent review are complete.