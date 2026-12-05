# Qaspa / Rusty Kaspa tree inventory

This is a machine-generated, source-tree snapshot manifest for migration planning. It inventories tracked Git blobs (files), not directories. It does not classify semantic behavior or prove that a change is safe to port.

- Common base: `3be6630fea6eccc87c906b632f3cd1ec2152907a` (kaspanet/rusty-kaspa and qaspa-org/qaspa)
- Upstream head: `68cf8a51ff7c39a82b85d85c85eb818a51c2b6d1`
- Qaspa head: `d32b0316c63b20b87f9bd3341f498c777317cc72`
- Common-base tracked blobs: 1212
- Upstream tracked blobs: 1349
- Qaspa tracked blobs: 3459
- Upstream changed paths: 669 (added 168, modified 470, deleted 31)
- Qaspa changed paths: 2475 (added 2247, modified 228, deleted 0)
- Paths changed on both sides: 141

## Reconciliation documents

- [Full synchronization plan](../RUSTY_KASPA_FULL_SYNC_PLAN.md)
- [Reconciliation addendum for PR #16, PR #19 and PR #20](../RUSTY_KASPA_SYNC_RECONCILIATION.md)

The addendum clarifies that the PR #19 one-time ML-DSA invoice proposal is a candidate design, not an approved or production-qualified payment path. It reconciles script/output/witness sizes, mempool and mass constraints, key lifecycle, signing domain, privacy limits and owner decision gates. It also records PR #20's current-master API security fix and the second Chi XFF advisory that made v5.3.0 insufficient; PR #20 now targets v5.5.0 with a direct-peer spoof regression test.

## Inventory files

- `upstream-changed-paths.tsv`: complete upstream tree delta relative to common base, with blob SHAs.
- `qaspa-changed-paths.tsv`: complete Qaspa tree delta relative to common base, including PR #17 restored services and Qaspa-only additions.
- `overlap-paths.tsv`: exact paths changed on both sides, with both statuses and blob SHAs, plus review status/disposition/evidence columns. All 141 overlap paths now have source-level review status and explicit dispositions; none remain NOT_REVIEWED. These are a reconciliation queue, not proof of textual conflicts.
- `commit-review-ledger.tsv`: all 172 upstream-side and 197 Qaspa-side commits, including parent SHAs. The first 112 high-impact upstream commits and 123 Qaspa PQ/privacy/E2E/FFI/service-restoration history commits have explicit review status/disposition/evidence notes; 266 of 369 rows are reviewed and 103 remain unreviewed or require parent/patch review. Inventory coverage is not semantic review.
- `non-overlap-source-review.tsv`: a separate source-review sidecar for high-risk paths that changed on only one side and therefore do not appear in the 141-path overlap ledger. Nine non-overlap paths are reviewed (wallet mass estimator, PSKT conversion, Qaspa's generic signer, test-only stealth notification helper, Qaspa ML-DSA master wallet/delegation, ML-DSA BIP39 entropy provenance, upstream shared UTXO index core, Qaspa BlockAdded stealth scope and Qaspa specialized subscription-array wiring); these do not inflate overlap or commit review counts.

Method: GitHub Git Trees API recursive tree responses for all three exact refs; all responses reported `truncated=false`. Entries were filtered to `type=blob`, then path and blob SHA compared. A path is classified as ADDED, MODIFIED or DELETED. Rename detection is intentionally not inferred from matching blob SHAs; Git rename detection is a separate review step.

Important limitations:
- Blob SHA change means file content changed, not necessarily a merge conflict.
- Same-path overlap is a risk indicator; content may merge cleanly or be semantically incompatible.
- Different-path changes can still interact through APIs, types, dependencies, serialization and consensus.
- Generated/vendor/cache files are included if tracked. Classify them before implementation rather than treating every path as hand-written source.
- Rebuild these manifests if either baseline ref moves.

These manifests correct the earlier capped Compare API view. GitHub Compare returned at most 300 file entries; the tree-based inventory is complete for the tracked paths at the three exact refs above.


## Semantic review progress

The reconciliation addendum records source-inspected batches covering 112 upstream commits and 50 Qaspa-history commits. This is a first pass, not a completed audit of the ledger. In particular, the Toccata/covenant/SeqCommit/multidimensional-mass changes remain coherent deferred bundles, the upstream hard-fork activation value is not adopted, and the explicit coinbase mempool rejection is a generic port candidate with Qaspa ingress regression tests required. See [reconciliation addendum](../RUSTY_KASPA_SYNC_RECONCILIATION.md) §12.


The first overlap review batch is recorded in the reconciliation addendum §17. It preserves the Qaspa-specific network identity and mass model, and explicitly rejects a blind copy of upstream Toccata script/mempool limits.

The second overlap review batch also identified a concrete opcode-map collision: Qaspa currently has `0xc4` unused, while upstream Toccata assigns `0xc4` to `OpTxPayloadLen`. Do not use `0xc4` for the proposed Qaspa context-aware ML-DSA opcode without a collision-free/versioned design; see reconciliation addendum §18.

The third overlap batch also reviews transaction-version validation, lane-gas block accounting, Qaspa's direct ML-DSA script template, canonical Bech32 validation and the Qaspa wallet generator's classical stealth/mass divergence; see reconciliation addendum §19.

Related service security work: [PR #20 — secure API rate limiting and update MVP security audit](https://github.com/qaspa-org/qaspa/pull/20). PR #16 is closed without merge and remains historical audit evidence; PR #20 is its current-master replacement.

The service-restoration commits `c29980a4` and `d32b0316` are now dispositioned as the preserved post-restore baseline; see reconciliation addendum §21.

The fourth overlap batch found a hard gRPC protobuf wire collision: Qaspa and upstream reuse field numbers 1114/1116/1118/1120/1122 for different request types. Reconcile field numbering or version the service before merging generated bindings; see reconciliation addendum §22.

The fifth source-review batch also identifies the upstream covenant/SeqCommit opcode reassignments at `0xc0` and the `0xc4` OpTxPayloadLen collision; see reconciliation addendum §§18 and 23.

The RPC review now follows the gRPC schema through server dispatch, generated message converters and Kaspad request/response registration; all must be reconciled together with the field-number fix (§24 of the reconciliation addendum).

The RPC review also found a P1 unbounded-allocation pattern in `RpcScriptVersionCursor::deserialize`: an untrusted u32 length is allocated before bounds checking. The valid UTXO index key is bounded to 10,046 bytes; reject larger values before allocation and add a wRPC malformed-frame E2E. See reconciliation addendum §25.

The restored pool adapter is also explicitly qualified as development-only until it validates immutable Qaspa chain identity, performs full network-bound address decoding and supports the approved PQ invoice spend path; see reconciliation addendum §26.

The dependency review found a separate Qaspa BIP32 bug: `XPrv::ct_eq` compares `self`'s key bytes to itself rather than `other`. Upstream commit `c7d73f25` fixes it; port as a small independent correctness change with regression tests (§27).

The sixth upstream review batch records compute-budget input mass, v1 sighash/PSKT serialization, coinbase version and runtime resource-meter changes as one deferred Toccata protocol package (§28); no individual field/limit cherry-pick is considered safe.

The indexer overlap review also flags Qaspa's `StealthAnchorHintCache` as an unbounded DashMap with no eviction in the inspected type; call-site reachability and retention must be established before expanding or porting it (§29).

The seventh upstream review batch covers WASM mempool request compatibility and `mass`/`storageMass` JSON aliasing, build metadata isolation, toolchain, and optional Risc0/test-only changes; see reconciliation addendum §30.

For the concise operational checklist of P0/P1 implementation gates and the distinction between starting Phase 0/1 and starting a specific implementation package, see reconciliation addendum §31.

The ScriptClass compatibility review explicitly protects serialized enum discriminants: append PQ key-hash and covenant classes without reordering existing variants; add old-index and Borsh round-trip compatibility vectors (§32).

The ScriptClass review in reconciliation addendum §32 concerns a Qaspa-only divergence from the common base; it is deliberately not counted as one of the 141 same-path overlap entries.

The wallet review in reconciliation addendum §33 confirms that Qaspa's 66-byte signature and 148-byte P2PK dust assumptions are not ML-DSA-44 estimates, and that PSKT compute-budget support and a typed ML-DSA transaction signer remain unqualified. See `non-overlap-source-review.tsv` for exact blob refs.

The wRPC review found a service-readiness gap: Qaspa logs a bind/listen failure in a detached task while the service supervisor can continue waiting as if it were running. Add a typed serve/readiness result before treating wRPC as production-ready (§34).

PR #20 also removes implicit Clone from ML-DSA keypairs/MasterSeed, enables the ML-DSA `zeroize` feature and wraps both HKDF-derived signing/master-seed buffers in `Zeroizing` (fixing an early-error path that previously bypassed a manual wipe). Generic Serde/Borsh serialization remains; authenticated encrypted wallet-storage qualification is still an explicit gate (§35).

The Kaspad/mining review (§36) keeps covenant indexing opt-in, preserves legacy DB upgrade and retention safeguards, defers lane-based feerate/mass changes as a single Toccata package, and keeps Qaspa's stealth mempool policy while porting the separate coinbase guard.

The eighth upstream review batch identifies a Qaspa genesis-pruning-point guard to port, distinguishes a small UTXO key-capacity optimization from the still-open RPC cursor allocation issue, and defers SMT blue-score/pruning plus DAA-paginated UTXO API as coherent features (§37).

The daemon UTXO-propagation test race is also fixed in PR #20: listeners are subscribed before maturity mining, final block/DAA notifications are awaited from both nodes, and stale notifications are drained before fresh propagation checks (§37).

The sixth overlap review batch also covers persistent SMT stability flags, `storageMass`/`covenantId` WASM compatibility and preservation of Qaspa's default stealth-only mempool policy (§39).

The sixth overlap batch covers persistent SMT stability flags, WASM `storageMass`/`covenantId` compatibility, and Qaspa's default stealth-only mempool policy; see reconciliation addendum §39.

The ninth upstream review batch covers covenant VM stack-extraction/public APIs, WASM covenant-genesis helpers, introspection opcodes and covenant-activation minimal-data policy; see reconciliation addendum §40.

The tenth upstream review batch records the Toccata pre/post script-limit, resource-meter, block-version and activation changes as a single deferred consensus-fork package; see reconciliation addendum §41.

The eleventh upstream review batch records the DB meta-version, SMT no-op IBD flag, selected-parent SeqCommit validation context, pre-activation P2P relay-fee policy, and covenant-gated stack-signature/non-minimal-boolean opcodes; see reconciliation addendum §42.

The twelfth upstream review batch covers KIP-17 covenant script/API changes, KIP-21 SeqCommit/SMT stores and IBD migration, plus ZK precompile hardening; these remain atomic deferred consensus packages (§43).

The main plan's DEC-01/02/03 decision briefs now include preliminary LOC, complexity, expected reliability and current-confidence scores for the leading alternatives. They are explicitly estimates (±50% before full patch review), not owner approvals or benchmark results.

Current implementation follow-through is tracked in PR #20: latest HEAD `d08703346c68eaa1947510b9dd80de86fbf4d4bd`, 87 changed files / 347 commits. It includes the Chi v5.5.0 trusted-proxy/rate-limit fix, RPC cursor pre-allocation bounds, BIP32 equality fix, ML-DSA zeroization, delegation watcher lifecycle fixes, API/Testcontainers E2E, full-stack devnet→indexer→API→Socket.IO→Explorer browser checks, Stratum input/cardinality bounds and txscript diagnostics. Five exact-head workflows are registered: Full-Stack E2E `47526672175`, root Tests `47526672151`, Services API `47526672222`, Services explorer `47526672131`, and Services Python `47526672174`; all 13 jobs were queued at the latest check, so no PASS is claimed. PR #20 is open/non-Draft and mergeable but unstable; it remains two commits behind current master and has no independent APPROVED.

The ninth overlap batch reviews the RPC trait, generated gRPC client routes, WASM conversion surface and wallet derivation guards; see reconciliation addendum §45.

The tenth overlap batch covers native/WASM client error mapping, txscript error variants, address-tracker bounds/mutation semantics and the Qaspa stealth UTXO notification state machine; see reconciliation addendum §46.

The eleventh overlap batch covers ML-DSA master key storage, wallet settings, fail-closed stealth payment conversion, WASM signing/UTXO maturity errors and non-panicking UTXO sync shutdown; see reconciliation addendum §47.

The twelfth overlap batch reviews versioned wallet payload decoding, ephemeral-key/ML-DSA storage exports, the WASM mass semantic change, and preservation of custom-script/stealth outputs alongside upstream tx-v1/covenant support; see reconciliation addendum §48.

The thirteenth overlap batch covers wallet master/delegation request/event/WASM surfaces and multisig/watch-only xpub-count validation; see reconciliation addendum §49.

The fourteenth overlap batch records the protobuf tag-10 `mass`/`storage_mass` semantic collision and a Qaspa optional-header u32→u16 truncation; both require version-aware wire handling and checked conversion (§50).

The fifteenth upstream review batch records unknown-script-version acceptance semantics, SMT sync progress, covenant RPC conversion, and tx-v1 mass/compute-commit serialization and activation dependencies; see reconciliation addendum §51.

The sixteenth upstream review batch adds the block-reward RPC compatibility requirements and explicit WASM script-builder flags; upstream GetBlockRewardInfo uses protobuf fields 1116/1117 already occupied by Qaspa view-tag messages, so reallocation/versioning is mandatory (§52).

The seventeenth overlap batch covers strict wallet key-data ID validation, Qaspa network-specific maturity/compound mass, raw stealth generator outputs, SMT sync notification union and transactional PSKT WASM state rollback; see reconciliation addendum §53.

The eighteenth overlap batch traces the RPC service's bounded ML-DSA anchor/stealth surface and the WRPC WASM client methods alongside upstream reward/SeqCommit/covenant endpoints; safe-RPC privacy and cursor limits remain mandatory (§54).

The nineteenth overlap batch closes the RPC operation mapping path through protobuf tags, gRPC client/server dispatch, WRPC router/client and model tests; see reconciliation addendum §55.

The fourth Qaspa-history batch confirms that the original `e2e_comprehensive.rs` was VM-level only, not monetary/network E2E; it also records the early `0xc5` opcode assignment, the 2,500-byte pushed-element bound and versioned stealth coinbase metadata (§56).

The fifth Qaspa-history batch reviews ML-DSA sigop/mempool accounting, mainnet-disabled activation settings, delegation Borsh v1/v2 migration and expiry watcher behavior. PR #20 fixes the watcher overflow and Arc reference cycle; automatic derivation while RPC activation status is unavailable remains an explicit wallet policy choice (§57).

The later overlap batches document the UTXO index storage-layout migration, staging SMT flag, PSKB stealth-address compatibility, address-manager ban timestamp handling and notification subscription contracts (§§63 and 65). The current overlap ledger is now complete at 141/141 source-reviewed paths; see reconciliation addendum §66. The latest PR #20 adds an active gRPC stream cancellation integration test; all exact-head workflows remain queued (§61).

The notification review confirms the full/reduced BlockAdded subscription state machine and legacy v1→v2 scope decode. It also flags that `StealthUtxosChangedNotification` in `notify` is currently test-helper-only; production RPC message definitions do not by themselves prove producer/subscription delivery. See reconciliation addendum §65.

The final inventory recount confirms 141/141 overlap paths have non-empty source review status, disposition, evidence and timestamp; 266/369 commit rows are reviewed, with 103 still requiring patch/merge-parent review. See reconciliation addendum §66 for the exact readiness boundary.

The ML-DSA invoice script limit distinction is explicit: 2,500 bytes per VM push element, 10,000 bytes for complete VM/consensus script, but 2,500 bytes for the entire input signature script in mempool standardness. The 3,739-byte key-hash scriptSig therefore fails current relay; a class-aware 4,000-byte PQ-only exception is a candidate, not an approved global change (§§2.2/11).

The ninth upstream review batch records the six Toccata cleanup commits as one post-activation bundle, defers the ZK/KIP-21 and workflow-rs/wasm ABI migrations, and adds the bounded output-index error-count fix to PR #20 (§67).
