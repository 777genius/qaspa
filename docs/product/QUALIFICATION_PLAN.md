# Qaspa — End-to-End Qualification and Evidence Plan

**Status:** Planned checks and required evidence. Nothing in this file is a runtime PASS.

**Parent:** [Execution map](README.md). This expands [MVP_ACCEPTANCE.md](MVP_ACCEPTANCE.md) without weakening its gates. The first A release must satisfy the wallet/service-only constraint in [UPGRADE_COMPATIBILITY.md](UPGRADE_COMPATIBILITY.md).

## 1. Test the released behavior, with a small number of real environments

Reuse the repository's Rust integration harness and existing service/browser tooling. Add focused scenarios and machine-readable evidence to those tools. Do not introduce a separate test platform, generic workflow engine, public faucet or production deployment solely to qualify these changes.

| Environment | Purpose | Components and data |
|---|---|---|
| E0 — contract and component | Fast correctness feedback while implementing the finalized candidate | Native Rust tests; applicable WASM/address/service parsers; public test vectors |
| E1 — first money path | Join the wallet and reward work early | Two nodes, two real PQ wallets, valid declared dev-only reward funding; actual consensus/mempool/P2P |
| E2 — network and services | Qualify the Stage B integrated product | At least three nodes, miner/bridge as applicable, indexer, PostgreSQL, API, socket and browser; populated chain and deterministic fixture manifest |
| E3 — hardware/release rehearsal | Qualify real deployment and reward behavior | Named ASIC/firmware, released bridge/node/wallet binaries, final candidate parameters and clean-machine procedure |
| E4 — compatibility rehearsal | Qualify the first A update | Preserved E2/E3-derived B data and released B binaries, A wallet/services, old and new backups, existing and new UTXOs |

Use test funds and clearly separated data directories. A dev-only difficulty, maturity override, preallocation feature or relaxed policy is recorded in the run manifest and cannot qualify the corresponding production rule. A real valid dev reward is the primary money-path funding method; the inherited classical/placeholder faucet is not its substitute.

The first CLI release can qualify one explicitly declared native platform first. Publish only the platform support actually demonstrated. Native/WASM or service-language consumers that are included in that release must still pass their shared contract vectors.

## 2. Minimal evidence package

Each run must identify:

- product stage and environment profile;
- repository, exact source/test commits, dependency lock and toolchain;
- each binary/container artifact digest and build features;
- selected upstream baseline and protocol-contract/corpus revision;
- Chain ID, genesis hash, network parameters and enabled policy overrides;
- participating node/client/service versions and data/schema versions;
- exact command, start/end times, timeout and exit status;
- named scenario assertions, counts and PASS/FAIL/NOT-RUN outcome;
- public transaction/block IDs, relevant acceptance/maturity states and before/after balance/UTXO assertions;
- sanitized logs and diagnostics needed to understand a failure;
- independently reviewed contract/release findings where applicable.

The implementation should extend existing workflow artifacts with a small JSON result manifest and logs. Field names and paths may be finalized with the harness; this plan does not claim such a runner already exists. Do not upload real private keys, production credentials or unencrypted wallet backups.

A later commit requalifies affected behavior. Evidence from an unchanged binary may be retained with explicit provenance, but it must not be relabeled as a new exact-HEAD execution. Documentation-only edits do not justify rerunning expensive hardware tests whose inputs are unchanged.

## 3. Stage B scenario matrix

| ID / gate | Scenario and prerequisites | Required observation | What does not qualify |
|---|---|---|---|
| B01 / G0 | Pinned release contract, corpus and selected upstream map | Byte/field definitions agree; all release-critical values are resolved and frozen; required review disposition recorded before mainnet. Explicit open measurements are allowed only at the earlier E0 candidate checkpoint | A score, an AI approval, unresolved release-critical parameters or prose saying a review is needed |
| B02 / G1 | Two clean builds with the same identity/genesis inputs | Byte-identical genesis/manifest; distinct configured network identities recognized correctly | Renaming Kaspa strings or accepting an HRP alias |
| B03 / G2 | Supported compact payment/change/reward outputs and genuine PQ wallet signer | Every declared valid path verifies under the same chain/suite/context contract | VM-only success with a legacy generic signer |
| B04 / G2 | Defensive contract validation suite | Wrong identity/context/suite, malformed encodings and unsupported monetary semantics fail according to the finalized specification | Mempool rejection offered as proof of consensus authorization |
| B05 / G3 | Canonical supported transaction shapes | Wallet/node calculators agree on serialized size, mass, dust, rounding and fee; accepted transactions relay and are mined | A hard-coded classical-size estimate or a global cap increase |
| B06 / G3 | Resource and admission boundaries from the frozen candidate | Defined limits hold across supported input/output shapes; measured verification cost supports selected resource charges | Copying historical 3,739/4,000/2,500 values after a format change |
| B07 / G4 | Ordinary address creation, payment, change and send-all | Independent receive/change/reward keys are durable and backup-covered before exposure; exact amount/fee/change behavior; restart preserves control | A master/delegation account without an ordinary PQ transaction path |
| B08 / G4 | Verify a backup, then use new covered receive/change/reward keys, lose local state and restore; also interrupt saves | Restored wallet finds and spends all covered funds, including new change; uncertain restored inventory is retained/watched but not reissued; failed migration/write preserves a recoverable original | A balance display, or restoring only pre-backup-used keys without a subsequent restored spend |
| B09 / G5 | Real valid reward funding and required BlockDAG reward branches | Rewards pay the approved PQ format, total amounts match rules, maturity is enforced and each relevant reward path is spendable | Only validating the current miner's requested payout address |
| B10 / G5 | Named physical ASIC and released bridge | Accepted work produces a block/reward through the intended protocol; mature reward is spent by the PQ wallet | A simulator, accepted share alone or unspent coinbase |
| B11 / G7 | Three nodes with persisted chain/wallet state | Transaction relay, accepted state, restart, temporary partition/reconnect and reorg converge to consistent UTXOs/balances | Two processes reporting they started |
| B12 / G7 | New node and supported rescan/history source | Fresh sync and restored-wallet scan reach the declared completeness point; pruning/incomplete history is handled honestly | Recent-tip indexer bootstrap presented as complete history |
| B13 / G8 | Populated fixture manifest covering payments, reward maturity and reorg | Node, DB, API, socket and browser agree on accepted/reverted state, amounts and balance | Block appearance alone, skipped fixtures or a readiness echo |
| B14 / G8 | Service restart, cursor replay and database recovery | No missing or double-counted payment; identity and completeness remain explicit; clients converge after reconnect | An HTTP 200 with a wrong-chain or unreachable application dependency |
| B15 / G9 | Reproducible release build and clean install | Published candidate artifacts/config match the manifest; install, backup/recovery and operator runbook work | A successful build with untested defaults |
| B16 / G9 | Supply/emission and launch procedure audit | All initial allocations/rewards accounted for; software/configuration/start procedure reproducible under the selected profile | A fair-launch slogan or a promise that large miners cannot participate |

Required cases are present and asserted, not silently skipped. Optional features such as pool/faucet/Flutter are absent from the B release profile unless explicitly included and qualified. Their absence must not disable the core wallet, reward or service assertions.

## 4. First integrated slice and dependency joins

The phase numbers are planning groups, not an instruction to finish an entire group before starting the next.

1. P0 publishes a concrete candidate shared contract and fixtures. The required cryptographic review can proceed alongside implementation; public enablement still requires its resolution.
2. P1 implements the compact output/verifier/normal signer/storage/resource path while P2 implements independent dev genesis and the minimal valid compact-PQ reward path.
3. Join these branches/components at E1: mine/mature a valid test reward, pay another real wallet, receive and spend, restart, restore and spend again.
4. Measure actual transaction size/verification cost and feed findings back into the pre-release P0/P1 contract. Freeze updated vectors before treating them as the release candidate.
5. Extend E1 to E2 with three nodes, reorg/sync, explicit fixtures and live services.
6. Add E3 hardware and release qualification. Do independent service/packaging work while hardware or review evidence is pending; keep the missing result visible.
7. Record the exact qualified B binaries/configuration/data sample for the A compatibility suite.

No phase may use temporary classical funding or permissive policy to claim that the final PQ money path works. A deliberately relaxed lower-level experiment can be useful, but it has a separate profile/result.

## 5. Exact amount, state and completeness assertions

### Amounts and resources

Test atomic-unit serialization and exact sums across Rust, JSON/RPC, Go/Python/JavaScript consumers and the browser where those paths exist. Cover the declared supported range and fee/change rounding. Avoid floating-point round trips for ownership/accounting values.

Construct expected accounting from the fixture manifest and independent node observations. Compare transaction amounts, reward amounts, fees and balances; do not accept two services merely agreeing with the same faulty cached value.

### Acceptance and reorg

A transaction's presence in a block is not sufficient proof of its accepted effect in a BlockDAG. The fixture manifest identifies accepted, reverted, pending and mature/immature cases according to the selected node contract.

After a reorg or delayed notification, check UTXO membership and spendability, wallet balance and transaction state, indexer records, API responses, socket-driven updates and what the browser shows. A prior paid/confirmed label must not suppress reconciliation.

### History completeness

Record the first indexed checkpoint and chain identity. Verify that a fresh indexer is actually complete for the advertised range. Check recovery from an empty database, a saved cursor, an interrupted backfill and a stale/replayed event.

For wallet restoration, explicitly prove the supported discovery guarantee. A source capable of current UTXO discovery need not claim a complete historical explorer; a source missing relevant outputs must return an actionable incomplete state.

## 6. A compatibility matrix: test old binaries, not a renamed new build

The first A release is not permitted to depend on changed consensus or standardness. Compare it with the recorded released B artifacts and parameters.

| Sender / recipient / node combination | Required result |
|---|---|
| B wallet → B wallet, B nodes | Existing baseline still works after any optional service rollout |
| A wallet ordinary payment → B wallet, B nodes | Same address/output/signing/relay contract; recipient remains usable |
| A-aware sender → A invoice, B nodes | Full invoice validation and fresh destination payment accepted, relayed, mined and validated by unchanged B nodes |
| B sender → validated B destination from an A invoice | Explicit supported compatibility flow; amount/chain/expiry expectations are not silently discarded |
| A wallet spends an existing B payment UTXO | Same funds/account remain spendable without a conversion transaction |
| A wallet spends an existing B mature reward | Same reward authorization and maturity contract |
| A wallet → A invoice with unchanged released B indexer/API/socket binaries | The same on-chain representation still parses and is accounted for by actual B components; existing public views remain correct and optional invoice UI metadata stays separate |
| B backup restored in A wallet | Recovers/spends the B funds actually covered by that backup |
| Updated A backup restored in A wallet | Recovers/spends new invoice funds and reports its metadata coverage accurately |
| Old wallet software sees a newer wallet data version | Supported read behavior or clear safe refusal; no silent data rewrite/corruption |

Publish the actual matrix outcomes. A failure involving changed transaction rules sends the feature back to its existing-contract design. A separately scoped future protocol upgrade needs its own plan; it is not an extra implicit step for first A.

## 7. A wallet and invoice recovery scenarios

| ID | Scenario | Required observation |
|---|---|---|
| A01 | Create/enable invoices in the existing B wallet | Same account, funds and shared key inventory; use already-covered unexposed keys when available, extending/backing up inventory only when needed |
| A02 | Invoice generation interrupted before/after persistence or export | No exposed destination without its keys; retry semantics prevent accidental key reissue or lost recovery state |
| A03 | Backed-up key batch exhausted; backup update fails | New issuance and sends requiring uncovered change stop safely with a usable instruction; existing keys/funds remain owned and recoverable, with no unconditional promise that every send can continue |
| A04 | Restore a stale snapshot with keys but stale issuance journal | Scan/retain all potentially exported keys; never recycle a destination solely because it has not received an on-chain payment |
| A05 | Partial, excess, duplicate and late payment | Defined amounts/states/warnings; expiry or a paid label does not make later real funds disappear |
| A06 | Payment/reorg/reappearance and service restart | Invoice/UTXO state converges without duplicate credit, lost keys or a stuck terminal label |
| A07 | Old B backup lacks future independent A keys | The documented limitation is explicit; no false successful recovery claim |
| A08 | Invoice transport and unsupported sender | Bounded parsing; exact destination/chain and optional payment constraints remain visible; no automatic network fetch or silent downgrade |
| A09 | Existing funds to fresh destinations and co-spending | Public linkage is accurately described; no retroactive anonymity assertion |
| A10 | Populated B-to-A update and crash recovery | Upgrade does not reset chain, force a sweep/new account or unconditionally reindex; supported rollback/recovery preserves access to both old and new funds |

These tests qualify funds control, recovery and protocol behavior. They do not prove an anonymity theorem. The reviewed privacy claim and its operational assumptions remain separate evidence.

## 8. Failure classification and continuation

| Observation | Recorded result | Next action |
|---|---|---|
| Required daemon, fixture, service or dataset missing | FAIL or NOT RUN with explicit reason; never PASS | Repair environment/fixture and continue independent work |
| Assertion failure | FAIL | Diagnose and fix; rerun the affected scenario and impacted dependents |
| Runner queued or job executing | QUEUED / IN PROGRESS | Wait through the normal system while doing independent work; do not create repeated replacement jobs |
| Named ASIC unavailable | Hardware qualification NOT RUN | Continue software/fixture/operator work; do not substitute a simulator as hardware proof |
| Review finding remains open | Required review incomplete | Resolve the finding while continuing unaffected work; no mainnet qualification claim |
| Optional feature excluded from profile | NOT APPLICABLE with declared scope | Keep its results separate; do not count an excluded feature as tested |
| Only documentation changed | Documentation checks | Do not rerun unrelated expensive runtime suites; preserve exact provenance of earlier results |

A required test that skipped is not a successful release gate. A demonstration profile can be complete without qualifying every mainnet requirement, but the report must identify that profile.

## 9. Existing entry points and proposed additions

The following are existing repository entry points, not commands run for this planning PR:

| Existing entry point | Useful scope | Required extension/boundary |
|---|---|---|
| `cargo test --release --locked -p kaspa-mldsa` | ML-DSA component behavior | Reviewed dependency/API/context/randomness vectors; not money E2E |
| `cargo test --release --locked -p kaspa-txscript` | Script behavior | Final shared B contract, supported monetary semantics and consensus integration |
| `kaspa-testing-integration` crate | Node/wallet integration foundation | Named B money/reward/reorg/restore scenarios with explicit prerequisites |
| Service workflows under `.github/workflows/` | API, Python, Explorer and optional pool/faucet components | Use the frozen B identity/format and profile-appropriate fixtures |
| `services/e2e-tests/explorer/Makefile` | Existing service test orchestration | Replace no-op seed/readiness behavior with real verified fixtures before using it as qualification |
| PR #20 live full-stack work | Node → indexer → DB → API → socket → browser foundation | Consume the reconciled implementation, exact SHA and results; it is not automatically B money-path qualification |

When implementing, inspect the current test names/options and document the exact invocation in that change. Avoid invented executable names in a release checklist. New scenario fixtures and the small JSON evidence output are planned artifacts, not currently passing tests.

## 10. Planning-review completion versus implementation completion

This plan is complete when every critical requirement maps to an implementation phase, a decision closure and an observable qualification scenario, with no circular dependency or hidden A requirement in B. That review can be performed on this documentation PR.

Implementation completion requires actual code and the applicable runtime/review evidence. Public launch additionally requires a concrete release decision and environment. Keeping these states distinct lets work proceed without turning a plan, a draft PR or an environment that merely starts into a completed network.

## Source baseline for existing entry points

- [Integration crate manifest](https://github.com/qaspa-org/qaspa/blob/66aef64f3830a4b5bdc5431bdf27c54f59c43fca/testing/integration/Cargo.toml).
- [Existing Explorer E2E Makefile](https://github.com/qaspa-org/qaspa/blob/66aef64f3830a4b5bdc5431bdf27c54f59c43fca/services/e2e-tests/explorer/Makefile).
- [Repository README test commands](https://github.com/qaspa-org/qaspa/blob/8227c4181dd5808430f064f5afc0001ba3a6d3e4/README.md).
- [Observed PR #20 integration branch](https://github.com/qaspa-org/qaspa/tree/30b16d0f6f046d64e62fb3314b1798cad66faa85). Its presence is source evidence only; live checks must be reread when used.
