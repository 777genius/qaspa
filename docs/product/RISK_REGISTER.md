# Qaspa — Critical Risks, Failure Boundaries and Review Record

**Status:** Planning controls and required evidence. Implementation and runtime qualification remain open unless a future entry cites actual evidence. A risk addressed in prose is not a fixed implementation or a completed audit.

**Parent:** [Execution map](README.md). **Decisions:** [D01–D16](DECISION_REGISTER.md). **Execution/owners:** [Team handoffs](TEAM_EXECUTION.md). **Tests:** [Qualification plan](QUALIFICATION_PLAN.md).

## 1. How to use this register

This file explains why the critical steps exist and what to do when they fail. The phase documents own implementation order; the canonical protocol contract will own exact bytes/constants; qualification owns executable observations. Do not copy these into competing specifications.

**Critical** means a failure could violate money authorization, recoverability, accounting or the promised B-to-A boundary. **High** means a failure can make the product unavailable, misreport evidence or force avoidable rework. These are prioritization judgments, not statistical failure probabilities or a cryptographic security rating.

A stop condition blocks the affected step or release claim. It does not automatically block unrelated implementation, a properly labeled local experiment or a demonstration with a narrower declared profile. No mitigation may silently weaken an accepted claim.

## 2. Risk-to-work-to-evidence map

| ID / priority | Failure and consequence | Minimum control / owner | Qualification and stop boundary |
|---|---|---|---|
| R01 / Critical | Digest, address length, network identity or suite assumptions diverge; destinations or signatures become incompatible after funds exist | Joint D02/D03/D05 freeze; one reviewed byte contract/corpus. C owns, W/N/S consume; P0-03/05–09 | B01–B04; stop dependent public-format implementation on an undefined field, and release on unresolved final values/review. Source inspection and unrelated work continue |
| R02 / Critical | An inherited/unknown monetary path does not enforce the selected PQ authorization | Explicit creation/spend/reward eligibility table, exact genesis/nonspendable treatment; D04, P0-04/07, P1-01. C + N | B03/B04/B09; mempool-only rejection cannot close consensus policy |
| R03 / Critical | Signer/verifier/cache use different preimages, prevouts, transaction identities or contexts | Freeze transaction ID/full-hash/witness semantics, supported sighash modes and context-dependent validation placement. D04/D05, P0-08, P1-01/02. C | B03/B04/B11; cached and fresh decisions agree under relevant context changes; no tx-ID-only signature-validity assumption |
| R04 / Critical | RNG/dependency/secret lifecycle does not support the claimed security profile | Pinned reviewed library/API/features, supported signer targets, explicit entropy failure and secret-copy/lifetime review; D05, P0-05, P1-02/04. C + W | B01/B03/B04/B08; no classical/deterministic/empty-context fallback that silently preserves a stronger claim |
| R05 / High | PQ witness/resource cost differs from fee/admission assumptions; valid wallet sends cannot relay or remain unbounded | One class-aware resource model, measured shapes and explicit supported bounds; D06, P1-03, P2-04. C owns formulas, N integration | B05/B06; over-limit sends explain the limit; no invisible splitting/consolidation or global policy weakening |
| R06 / Critical | A crash or concurrent allocator exposes a key before recoverable persistence, or reuses one reservation | Existing storage with durable replacement, one writer, explicit allocation states and failure recovery; D08/D09, P1-04/05. W | B07/B08/A02/A03; no new exposure on unknown persistence/coverage. UI/background receive/change/reward/invoice calls share the boundary |
| R07 / Critical | Backup omits later independent keys, falsely covers a different batch, or restored stale inventory is reissued | Bind verified recovery contents to immutable key set/chain/suite; preserve uncertain restored keys for monitoring, retire them from new issuance. D09/D10, P1-04/06, P4-02/05. W | B08/A03/A04/A07; lost acknowledgement is reconciled, not assumed successful. A static old backup cannot recover keys never generated into it |
| R08 / Critical | Send timeout creates a second payment, frees still-used inputs/change or loses an unresolved intent | Persist signed bytes and P0-defined identity/input/change records before first broadcast; reconcile/rebroadcast the same transaction. D08, P1-05. W | B07/B08/B11; ambiguous submission is pending/unknown, not authority to recreate payment. Key-only restore cannot reconstruct a lost send journal |
| R09 / Critical | Only direct miner payout is tested; DAG fee/reward distribution or maturity is wrong | One expected reward ledger for all applicable blue/red/aggregate paths; actual acceptance and before/at/after maturity boundary. D07, P2-03/07. N | B09/B10/B11/B16; block/share presence or elapsed time alone is insufficient; expected amount and real spend must agree |
| R10 / High | Mining job or reconnect retains wrong chain/payout/template; ASIC proof is only a share | Identity-bound configuration/endpoint generation and bounded stale-work handling, covered payout key, named real hardware path. D02/D07/D13, P2-05/06. N | B02/B09/B10; stop affected job generation on identity/payout mismatch; software work continues while hardware is absent |
| R11 / Critical | Cursor advances beyond durable effects, backfill/live transition drops data, or replay counts value twice | Existing DB/process with idempotent entity updates, durable progress for complete effects, explicit backfill cutover and tail handling. D12, P3-02. S | B13/B14; inject interruption at persistence boundaries; readiness cannot be inferred from latest tip alone |
| R12 / Critical | Pruned/stale/wrong-chain source is treated as complete; restored funds remain undiscovered | Validate configured chain on every endpoint change; declare scan/index coverage, resume point and missing history. D10/D11/D12, P2-08, P3-02, P1-06. N + S + W | B02/B08/B12/B14; incomplete is explicit and actionable, never zero balance with successful recovery |
| R13 / Critical | Languages round money differently or UI presents inclusion as acceptance; asynchronously sampled totals disagree | Exact atomic representation, independent expected ledger, shared observation checkpoint and explicit lag/state. D11/D12, P3-03/05. S with N | B05/B13/B14; compare the same accepted view; disconnected/stale service must not claim current final accounting |
| R14 / Critical | Invoice retry changes destination, expiration hides funds, or identity/privacy is overstated | Durable canonical invoice + request identity; retain keys through cancel/expiry/reorg; authenticate recipient through declared delivery assumptions. D14/D15, P4-01–06. W | A02/A04–A09; no on-chain single-use/expiry claim, automatic refund, inferred refund identity or retroactive anonymity |
| R15 / Critical | First A needs changed B validation/relay or destructive data migration | Actual released-B binary/config/data fixture; unchanged money semantics; minimal local migration only when needed. D16, P2-09, P3-09, P4-05/07. W + N + S | A01/A10 and full compatibility matrix; return incompatible feature to design, never silently add node rollout/sweep/reindex |
| R16 / Critical | Test overrides reach public release, or rollback resets public money history | Profile-specific manifests, reproducible genesis/allocation, explicit point of no return and compatible recovery. D07/D13, P2-02, P3-06–08 | B02/B15/B16/A10; public genesis/history are not disposable recovery tools. Public launch requires the concrete release decision |
| R17 / High | Stale branch, no-op fixture, skipped scenario or queued job is credited as qualification | Exact artifact/config/corpus provenance and required assertion counts; targeted change-impact review. D01/D13, P0-13–15, P3-05. Integration | B01/B13/B15 and all gate evidence; missing/skip/queue is not PASS; only affected evidence is invalidated |
| R18 / High | Agents duplicate foundation code, mutate shared files or create circular prerequisites | One owner per shared surface, H0–H7 receipts, early funding and candidate/final-freeze distinction. [Team execution](TEAM_EXECUTION.md) | Consumer review and integrated H4/H6/H7; no fake stubs counted as a completed join, no whole-team wait for an unrelated missing artifact |

Every row has an implementation owner and an observable closure. The exact cryptographic design, measurements and runtime results remain to be produced; this register does not convert them into settled facts.

## 3. Failure response: smallest safe action

| Event | Immediate behavior | Recovery / work that can continue | Forbidden shortcut |
|---|---|---|---|
| Key save/backup verification fails | Stop exposing affected fresh keys and sends needing uncovered change | Preserve prior valid wallet; repair/verify coverage; monitor existing keys | Reuse a supposedly unused destination or mark coverage from a success message alone |
| Save interrupted / outcome unknown | Reopen a recoverable committed state; keep uncertain allocation unavailable for new use | Reconcile the existing small record; retain uncertain keys | Overwrite original state or treat absent journal entry as proof nothing escaped |
| Signing entropy/API fails | Do not produce/send a fallback signature | Explain the specific unsupported/failed operation; existing ownership/monitoring remains | Quietly use classical, empty-context or unapproved alternate signing |
| Submission times out | Keep original signed transaction and reservations in a pending/unknown state | Query/reconcile authoritative state; rebroadcast the same bytes when appropriate | Assume failure, regenerate a second business payment or promise cancellation of propagated bytes |
| Wallet restored from older copy | Recover covered keys, retire uncertain inventory from new issuance, show journal/scan limits | Scan supported data and watch late funds; establish new covered inventory when needed | Derive missing independent keys from a scan or claim exactly-once payment intent recovery without its record |
| Reorg reverses acceptance | Reverse derived payment/accounting state according to authoritative chain view | Reconcile spendability, maturity and invoice totals; retain all keys | Delete a paid invoice's key, leave a stuck terminal paid label or infer acceptance from block inclusion |
| Indexer switches endpoints | Validate expected chain, cursor/resume availability and coverage before presenting progress as ready | Catch up or report incomplete; wallet uses only its qualified discovery path | Trust a synced flag, silently reset cursor to current tip, or report complete zero history |
| Index effect/checkpoint write fails | Keep progress at a durable complete point; retry idempotently | Repair/replay bounded affected data, preserving diagnostic state | Advance cursor first or perform an unconditional whole-chain reindex for every restart |
| Invoice issuance retry/cancel | Return the same persisted invoice for the same immutable request; conflicting terms are an error | Cancel future issuance while retaining disclosed/uncertain destination keys | Reassign the destination to a different invoice or infer no disclosure from no payment |
| Old software cannot read new wallet data | Refuse safely with actionable version/recovery information | Use supported newer software and preserved data/backups | Rewrite or discard unknown fields to force downgrade |
| A regression after issuance | Disable new invoice issuance if necessary, retain recognition/spending/monitoring of existing destinations | Compatible wallet/service recovery over the same B chain | New genesis, old wallet snapshot that loses A keys, altered B policy or forced token conversion |
| Consensus/accounting discrepancy on public chain | Preserve evidence/state; contain the affected local component and stop making unsupported readiness claims | Diagnose with protocol/integration owners; prepare a separately reviewed compatible fix or explicit incident decision | Claim that stopping one operator halts an open network, silently reset history or broaden A scope |

These responses are requirements for implementation/runbooks, not actions performed by this planning PR. Network broadcast is an external event: local cancellation or rollback cannot guarantee a transaction will never be accepted later.

## 4. Point of no return and release boundaries

| Situation | Permitted planned action | Required boundary |
|---|---|---|
| Local disposable network with synthetic funds | Reset/recreate explicitly identified test state | Keep test identity/data separate and record any dev overrides |
| Demonstration network with an announced reset policy | Reset only under that declared policy and authorized operational scope | Never present test balances as durable mainnet custody; do not silently erase another operator's state |
| B public monetary history exists | Compatible software/config recovery preserving identity, authorization and history | A new genesis or changed old-output semantics is not an ordinary rollback |
| First A feature rollback | Stop new invoices; preserve funds keys, pending transactions, reservations and late-payment monitoring | Roll back only to software/data handling proven to preserve already issued A funds; a pre-A copy alone may be insufficient |
| A design needs changed consensus/admission | Return to same-contract design, or propose separate future protocol scope | Do not add a hidden mandatory node/miner rollout to this plan |

Do not invent a global emergency stop, administrative spend key or validator permission list for an open PoW network. Operational safeguards here concern the components the operator actually controls.

## 5. Scope controls that avoid unnecessary machinery

| Requirement | Smallest planned mechanism | Excluded expansion |
|---|---|---|
| Crash-safe key ownership | Existing encrypted storage, durable replacement, one writer and bounded inventory records | New database/service, distributed key allocator, unreviewed HD derivation |
| Reliable send retry | Existing wallet record for intent, original signed bytes, identity and reconciliation | Payment queue platform or false exactly-once promise after journal loss |
| Invoice retry/lifecycle | Local canonical invoice/reservation record over B inventory | Public invoice registry, second asset/spend authority, on-chain expiry |
| Index recovery | Existing relational transactions/checkpoints, entity idempotence and explicit coverage | Event bus, generic orchestration engine, unconditional reindex |
| Parallel implementation | One owner per shared contract, small handoff receipt and exact revisions | Framework for agents, approval bureaucracy or task/PR count as progress |
| Qualification | Extend existing harness/workflow artifacts with focused assertions and a small manifest | Separate testing platform, production faucet or unnecessary public deployment |

No new numerical probability, fee limit, batch size, retry timer or confirmation threshold is invented here. Owners select concrete bounded values from the contract, measured behavior and release profile; qualify those values and document user-visible effects. A resource estimate is not a schedule or security guarantee.

## 6. Planning review record

**Baseline of this review:** PR #24 at `9d9ba8a19fdf90a2ad78a56f7de864ae5dde0afa`; code inspection baseline remains `66aef64f3830a4b5bdc5431bdf27c54f59c43fca`. This records documentation findings, not a runtime audit. Detailed pinned source links are in the owning phase/compatibility documents.

| Finding from the first two passes | Correction required in the plan | Ownership / evidence |
|---|---|---|
| Cache placement and transaction identity were underspecified | Freeze witness/ID/full-hash semantics, populated-prevout source and contextual revalidation | P0/P1; B03/B04/B11; R03 |
| Backup coverage and lost acknowledgement lacked an exact key-set binding | Bind recovered contents to immutable batch/chain/suite; separate coverage from export-destination resilience | P1/P4; B08/A02–A04; R06/R07 |
| Broadcast timeout could be interpreted as a fresh payment retry | Persist/reconcile original signed bytes; distinguish full journal recovery from keys-only restore | P1; B07/B08; R08 |
| Invoice retries and cancellation could reuse an uncertain destination | Immutable request/canonical bytes; retain every possibly disclosed key | P4; A02/A04/A05; R14 |
| Index progress did not describe full backfill/live/crash boundaries | Qualify durable effects/cursor, low-traffic tails, derived mappings and declared coverage | P3; B12–B14; R11/R12 |
| Endpoint readiness could be mistaken for chain/history identity | Recheck configured identity and resume capability on switch/reconnect | P2/P3; B02/B12/B14; R12 |
| Money comparisons lacked a shared observation point | Reuse one reward/transaction ledger and checkpoint; expose lag explicitly | P2/P3; B09/B13/B14; R09/R13 |
| Software rollback and public-chain reset were conflated | Explicit prelaunch/public-funds boundary; A disablement retains keys/history | Compatibility/P3/P4; B15/A10; R15/R16 |
| Parallel implementation could duplicate shared foundations or wait for whole phases | C/W/N/S ownership, H0–H7, early funding and scoped blockers | Team execution; R18 |

### Independent consumer pass and integrated corrections

Three reviewers read across protocol, wallet, network/service and coordination boundaries. Cross-review found these additional ambiguities; they are corrected in the owning documents and rechecked in the combined plan.

| Finding | Integrated correction |
|---|---|
| H6/E3 could require publication before qualification | Qualify candidate artifacts, publish the same set, then use actual released B artifacts for A |
| H3 could imply reward tests must wait for wallet completion | Early funding unblocks wallet completion without waiting for every reward/ASIC case; independent cases proceed |
| Service/integration evidence ownership overlapped | S assembles service results; Integration owns cross-lane H4/H6/H7 assembly |
| Legacy rejection could be mistaken for size-bound proof | B rejects unsupported classes at any size; retained caps tested in applicable isolated/dev profiles |
| Deduplication could conflate ID with exact witness bytes | Monetary identities stay separate from raw/full-hash provenance under UC-13 |
| Whole PR/service-stack prerequisites could serialize work | Consume relevant PR portions; candidate fixtures unblock clients; node-backed wallet need not wait for explorer |
| Backup format name could imply all future keys/journals covered | Claims bind to actual verified key set; metadata/journal coverage separate |
| Retry promises could survive a missing restored journal | Intact-scope retry returns original bytes; old unavailable handles fail without allocation |
| Minimal migration sounded unconditional | Define open/version behavior; migrate only an actually changed representation |
| Shared-workspace rule conflicted with nonoverlapping ownership | Permit explicit owned files; prohibit changing/resetting others' uncommitted work |

The four planning passes are source/contract scope, ordered failure behavior, independent consumer review, and integrated consistency/change impact. The PR's final validation record identifies exact committed files and document checks. Source/runtime risks still require implementation evidence; these reviews do not qualify a public chain or replace independent cryptographic review.
