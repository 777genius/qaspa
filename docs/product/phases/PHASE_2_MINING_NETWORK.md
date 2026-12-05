# Phase 2 — Independent Network, PQ Mining Rewards and Multi-node Qualification

**Status:** Implementation plan; no test result or network launch is implied.

**Release:** Stage B shared foundation, retained unchanged by the first Stage A invoice update.

**Parent:** [Product plan](../QASPA_MVP.md). Related contracts: [upgrade compatibility](../UPGRADE_COMPATIBILITY.md), [Phase 0](PHASE_0_PROTOCOL_FREEZE.md), [Phase 1](PHASE_1_PQ_WALLET.md), [acceptance](../MVP_ACCEPTANCE.md).

## 1. Result and scope

A Qaspa node, wallet and Stratum bridge must agree on one independent chain, produce a valid compact PQ reward output, observe its maturity and spend it through the ordinary PQ signer. Multiple nodes must converge on the same accepted transactions and UTXO state after normal operation, restart and a controlled reorganization.

The same compact output class is used for ordinary receives, change, mining rewards and later invoice destinations. The first Stage A release must work with released B node binaries and B relay policy. Miners do not need to understand invoice lifecycle metadata to accept A transactions. New consensus semantics or a change of PoW are separate future work, not a fallback inside this phase or the first A update.

This phase owns G1, mining/network qualification for G3, G5 and G7. The canonical verifier and wallet implementation belong to Phases 0–1. Service persistence, browser checks and release operations belong to [Phase 3](PHASE_3_SERVICES_RELEASE.md). Pool accounting, public faucet, additional ASIC families and private coinbase rewards are not first-release dependencies.

## 2. Source evidence and assumptions

The source snapshot is `master` at `66aef64f3830a4b5bdc5431bdf27c54f59c43fca`. Observed inherited values are not approved Qaspa launch parameters.

| Observed boundary | Planning consequence | Pinned source |
|---|---|---|
| Mainnet parameters select inherited genesis, network enum and Kaspa seeders | Define an independent profile across node, bridge, wallet and services; a display prefix is insufficient | [Parameters](https://github.com/qaspa-org/qaspa/blob/66aef64f3830a4b5bdc5431bdf27c54f59c43fca/consensus/core/src/config/params.rs) |
| The inherited coinbase miner-script limit is 150 bytes, enforced by payload serialization | Qualify the final compact script through actual coinbase construction | [Parameters](https://github.com/qaspa-org/qaspa/blob/66aef64f3830a4b5bdc5431bdf27c54f59c43fca/consensus/core/src/config/params.rs), [coinbase](https://github.com/qaspa-org/qaspa/blob/66aef64f3830a4b5bdc5431bdf27c54f59c43fca/consensus/src/processes/coinbase.rs) |
| Coinbase pays eligible merge-set blue scripts and aggregates red rewards through distinct branches | Cover every reward-producing branch, not just the current miner's address | [Coinbase](https://github.com/qaspa-org/qaspa/blob/66aef64f3830a4b5bdc5431bdf27c54f59c43fca/consensus/src/processes/coinbase.rs) |
| Genesis DAA scores and subsidy scheduling retain upstream history | Recompute the manifest/supply model; do not copy checkpoint or activation numbers as new-chain defaults | [Genesis](https://github.com/qaspa-org/qaspa/blob/66aef64f3830a4b5bdc5431bdf27c54f59c43fca/consensus/core/src/config/genesis.rs), [subsidy logic](https://github.com/qaspa-org/qaspa/blob/66aef64f3830a4b5bdc5431bdf27c54f59c43fca/consensus/src/processes/coinbase.rs) |
| Standardness rejects `NonStandard` outputs and imposes signature-script and mass limits | Test actual normal-policy relay in addition to VM/consensus validity | [Mempool](https://github.com/qaspa-org/qaspa/blob/66aef64f3830a4b5bdc5431bdf27c54f59c43fca/mining/src/mempool/check_transaction_standard.rs) |
| Bridge documentation lists miner-specific job formats and an inherited payout example | Qualify a specific model/firmware using final Qaspa address and identity rules | [Bridge guide](https://github.com/qaspa-org/qaspa/blob/66aef64f3830a4b5bdc5431bdf27c54f59c43fca/bridge/docs/README.md) |

The candidate 37-byte output, approximately 3,739-byte witness and proposed 4,000-byte class limit in [PR #19's proposal](https://github.com/qaspa-org/qaspa/blob/3696ea1683149d370ec1a84a90e84235a77f0592/docs/plans/PQ_STEALTH_RECEIVE_V1.md) depend on Phase 0's final commitment, encoding and upstream reconciliation. Derive expected sizes from the frozen vectors rather than retaining these numbers after design changes.

## 3. Dependency order without a funding cycle

1. Phase 0 produces the shared specification and separate local/demo/public chain profiles. Its proposed artifacts are `docs/protocol/PQ_PAYMENT_V1.md` and `testing/fixtures/pq_payment_v1.json` with a small schema/README.
2. P2-01/P2-02 establish a local independent profile and reproducible genesis.
3. P2-03 publishes its minimum valid PQ funding artifact before its final spend/restore checks. This unblocks Phase 1's real money path without a package dependency cycle. A software miner on a controlled local network is sufficient for this early handoff.
4. Phase 1 completes ordinary signing, send/change and recovery against those UTXOs; P2-04 qualifies network relay/resources.
5. P2-05–P2-08 qualify the released mining route, hardware, reward edge cases and network recovery.
6. P2-09 preserves the B compatibility fixture consumed by Phase 4.

Physical ASIC access is not a prerequisite for implementing the local chain, serializer, signer or service tests. A local software miner cannot substitute for G5's physical-ASIC result before a public B release. Do not insert spendable UTXOs directly into the database or bypass validation to obtain a green money-path result.

## 4. Work packages

### P2-01 — One chain identity from configuration to operator tools

**Inputs:** Phase 0 identity, address rules, selected upstream baseline and profile contract.

1. Enumerate chain-sensitive boundaries: genesis/parameters, P2P discovery/handshake, RPC server information, data directories, wallet connections, bridge node/payout parsing, service configuration and release manifests.
2. Define explicit local development, demonstration testnet and public-release profiles. Isolate genesis/Chain ID, database directories and peer discovery; a network label alone is insufficient.
3. Expose expected immutable identity through existing node information/configuration surfaces, adding the smallest explicit field/check where missing. No identity service or plugin registry is needed.
4. Verify identity before accepting payments, serving mining jobs or showing a balance. Unknown or mismatched identity blocks the affected operation and produces a clear unavailable/wrong-network state.
5. Replace inherited seed/address examples in the release profile with reviewed Qaspa configuration. Development profiles use explicit local peers and cannot silently discover a public network.
6. Bind persistent data to its profile. Reject an accidentally reused directory without deleting or rewriting its contents.

**Source surfaces:** `consensus/core/src/config/params.rs`, `consensus/core/src/config/genesis.rs`, `protocol/`, `rpc/`, `kaspad/`, `bridge/` and their wallet/service consumers. Resolve exact implementation files against the selected baseline.

**Completion:** component identity matrix; clean start/restart; controlled wrong-profile/wrong-genesis checks at node, wallet, bridge and API boundaries. A `qaspa` label with a mismatched immutable identity must not pass.

### P2-02 — Reproducible genesis, emission and difficulty parameters

**Inputs:** P2-01 and resolved Phase 0 consensus/economic decisions. Fresh genesis and no premine are accepted directions; concrete values must still be materialized and reviewed.

1. Produce a versioned manifest of every field affecting genesis, validation, supply, maturity, timing, difficulty, activation and pruning, with units and derivations.
2. Identify inherited historical constants such as checkpoint DAA scores, subsidy offsets and previous activation schedules. Decide each explicitly for the fresh chain; do not apply blanket zeroing.
3. Generate genesis through canonical serialization/hashing and independently reconstruct identical bytes/hash on a clean build.
4. Calculate subsidy and cumulative supply with an independent integer-arithmetic reference. Cover phase boundaries, selected block-rate changes, rounding and eventual tail/termination behavior.
5. Audit genesis and first rewards for unaccounted spendable allocation. Distinguish genesis payload data from spendable outputs.
6. Simulate start-up, low-hashrate/stalled periods and controlled hashrate changes under selected DAA rules. Record block intervals and recovery; do not infer a throughput guarantee from a short successful run.
7. Publish the manifest/vectors with the candidate. Changes invalidate affected identity/consensus/reward qualification.

**Completion:** two clean-build genesis hashes, complete parameter manifest, independent supply calculation and DAA/boundary report. This task list does not approve numerical emission or activation values.

**Scope:** open fair launch remains the default. Whitelisted miners, new PoW and slow-start economics are separate proposals. An emission ramp does not guarantee exclusion of large external miners.

### P2-03 — Compact PQ rewards and valid development funding

**Inputs:** frozen output/verifier contract, P2-01/P2-02 and Phase 1's minimal durable, backup-covered key/address creation. The complete wallet send/restore path is not required for the funding handoff.

1. Make block-template construction accept the same canonical destination as an ordinary B payment. The compact script does not embed invoice IDs, a persistent wallet identity or a full long-term key.
2. Validate payout chain, output version, length and PQ semantics before mining. Reject unsupported/classical routes under the strict-PQ profile without substituting a default destination.
3. Exercise payload encode/decode and actual coinbase construction. Check miner-script and overall payload limits, boundary errors and canonical round trips.
4. Cover consensus reward paths as well as bridge input validation. Miner-provided scripts in accepted history must not bypass the selected PQ policy when subsequent reward outputs are constructed.
5. Mine valid development blocks to the ordinary wallet and record the real maturity condition and accepted UTXOs.
6. Publish the initial funding artifact immediately: configuration digest, destination/key reference, block/accepting-block IDs, outpoints and expected maturity transition. Phase 1 can now implement and test spending/restore against valid funds. Use only explicitly non-production test material.
7. Once Phase 1's actual signer and recovery path are ready, reject an immature spend, execute a mature spend, relay it to another node and restore/spend a second reward. Add these transaction/results references to the existing artifact.

**Funding handoff:** accepted compact reward UTXOs and the documented maturity/identity fixture exist. This checkpoint unblocks Phase 1 without requiring its completed send/restore implementation.

**Full completion:** immature-spend rejection, valid mature spend/relay and restored-wallet spending of a second reward. These close the Phase 1/2 integration join; they are not prerequisites for producing the funding artifact. Physical hardware remains a separate qualification.

### P2-04 — Relay, fees and resources for the shared PQ class

**Inputs:** Phase 1 signing/class-aware policy/fee implementation and P2-03 funds.

1. Pass the frozen witness through contextual mempool admission and peers using normal B configuration. Record referenced UTXO class and serialized size.
2. Check the agreed whole-witness boundary separately from element, transaction and block limits. Preserve legacy-class bounds instead of globally enlarging limits.
3. Exercise 1–7 input shapes, change, send-all, dust, insufficient fee and change disappearance at fee boundaries. Expected admission follows final mass formulas; do not promise a fixed input count independent of transaction shape.
4. Compare wallet estimates, node calculations and block-template selection for the same transactions. Include a consensus-valid transaction outside relay policy to make the two contracts explicit.
5. Measure verification cost and CPU/RAM/bandwidth per transaction on minimum candidate hardware. Include bounded defensive invalid-input fixtures on a controlled network.
6. Record fee/mass/sigop calibration with raw measurements. Choose release thresholds with rationale before qualification; do not adjust thresholds after failure merely to obtain PASS.
7. Recheck adopted upstream mass/policy changes against the frozen shared B/A contract.

**Completion:** serialized fixtures, wallet/node mass comparison, peer/block results and resource report at an exact SHA. Generic service transactions or a permissive test-only stealth flag do not qualify this package.

### P2-05 — Stratum and mining-job integration

**Inputs:** P2-01 and P2-03's funding/template handoff, selected bridge build and one target device/firmware. Bridge integration does not wait for the completed wallet restore test.

1. Trace payout address through bridge parsing, node template request, miner data and submitted block. Check immutable node identity before serving jobs.
2. Preserve selected kHeavyHash/header/job semantics. Adapt the existing bridge's identity/payout contract rather than adding a second miner or changing PoW for privacy.
3. Verify final address length/characters survive worker-name parsing and device username limits. If firmware cannot carry the address, review an explicit bridge-configured payout mapping; never truncate it or silently redirect funds.
4. Check target/difficulty conversion, byte order, timestamp/nonce/extranonce handling and stale-template invalidation against node-validated work. Select the correct device protocol mode.
5. Exercise node disconnect/reconnect, wrong-network endpoint, stale work, duplicate submission and clean shutdown with local fixtures. Report rejection causes without logging wallet secrets.
6. Publish the minimal solo-mining configuration and exact node/bridge/device versions.

**Completion:** trace from a generated job to the exact node-accepted block, payout script and resulting wallet reward. Connection, accepted share or dashboard counter alone is insufficient.

### P2-06 — Physical ASIC qualification

**Inputs:** P2-05, authorized hardware access and intended controlled network profile.

1. Record model, firmware, relevant settings, bridge configuration, node build and genesis/Chain ID.
2. Mine a node-accepted block through the released bridge route; obtain reward outpoints from the authoritative node state.
3. Reach the actual maturity condition and spend the reward using the ordinary PQ wallet. Confirm accepted state on a second node and in Phase 3's explorer integration.
4. Restart device/bridge; verify correct new work and payout without replacing accounts or keys.
5. Preserve sanitized configuration/logs, hashes and repeatable operator instructions.

**Completion:** hardware-specific G5 evidence for accepted work, mature PQ reward and valid spend. Simulators/software miners remain lower-level evidence.

**Scheduling:** unavailable hardware leaves this specific result open, while implementation and local/demo qualification continue. This plan does not authorize hardware purchases, paid hashrate or publication of a network.

### P2-07 — BlockDAG reward, maturity and acceptance edge cases

**Inputs:** P2-03/P2-04 and a deterministic controlled DAG fixture.

1. Include eligible merge-set blue rewards and red reward aggregation, including fees and non-DAA treatment implemented by the selected baseline.
2. Verify every resulting spendable reward uses the required compact PQ contract. Synced and locally mined blocks use the same validation rules.
3. Compute maturity from the selected consensus definition, not wall-clock waiting, API confirmation labels or simple block presence.
4. Test before/after maturity, restart and controlled accepted-history changes. Recompute wallet spendability and remove a pending spend whose source becomes unavailable.
5. Compare subsidy, fee allocation and resulting balances to an independent expected ledger. Cover omitted/zero reward branches and arithmetic boundaries using the existing test infrastructure.
6. Cross-check service acceptance metadata after Phase 3 integration. Presence inside a block is not sufficient to count a transaction in accepted monetary state.

**Completion:** fixture DAG/identifiers, expected reward ledger, per-outpoint maturity/ownership checks and node/wallet agreement across history changes.

### P2-08 — Multi-node, restart, reorganization, sync and pruning

**Inputs:** local B money/reward path and three independent node instances.

1. Start nodes with separate directories and identical profile. Broadcast through one and verify propagation, accepted inclusion and UTXO results at the others.
2. Exercise delayed peer, restart, controlled temporary partition and reconnection. Measure convergence against authoritative accepted-state queries, not only matching displayed tips.
3. Restore a wallet and spend after convergence. Cover pending, accepted, removed and reaccepted transactions without double-counting payments/rewards.
4. Add a fresh node after history exists; verify initial synchronization and the final UTXO/acceptance state. Record the history/proof mode used.
5. Define the supported pruned-node recovery boundary. Test current-funds recovery using supported UTXO/index data and separately test full historical reconstruction through an archive/indexer where required. Current balance recovery does not imply complete history.
6. Handle unavailable/stale history sources or an unserviceable cursor explicitly. Choose a supported recovery source instead of silently showing incomplete history as complete.
7. Check incompatible chain/protocol and database/profile mismatch against the frozen rules without disabling validation for convenience.

**Completion:** node builds/topology, checkpoints, accepted transaction/outpoint results, recovery results and documented pruning/archive assumptions. Services use the same identity and acceptance boundary.

### P2-09 — Preserve the released B compatibility fixture for A

**Inputs:** B candidate passing applicable G1/G3/G5/G7 checks.

1. Preserve reproducible B binaries/configuration and a controlled fixture containing ordinary receives, change, immature/mature rewards and wallet backups. Any fixture keys are visibly non-production.
2. Record output/witness/verifier/relay contract, network fingerprint, expected balances/outpoints and artifact hashes in the evidence manifest.
3. Phase 4 creates A invoice transactions and proves that unchanged released B nodes accept, relay and mine them. Keep a B node unmodified throughout qualification.
4. Confirm existing rewards/payments remain spendable and mining destinations need no conversion. No snapshot, replacement coin or mandatory transfer of existing funds is required.
5. A feature that needs different consensus or relay semantics leaves the first A scope and becomes a separate future proposal. Do not disguise a failed compatibility check as a required node upgrade for invoices.

**Completion:** immutable B artifact references and fixture contract consumed by Phase 4. The final A check is executed in that phase.

## 5. Scenario checklist

| Scenario | Required observation | Gate |
|---|---|---|
| Fresh profile/genesis | Clean builds agree on identity and parameters | G1 |
| PQ development reward funding | Real UTXO, enforced maturity and actual PQ spend | G2/G4/G5 integration checkpoint |
| Shared PQ transaction across peers | Normal admission, matching fee/mass and accepted state | G3/G7 |
| Physical mining route | Named device, accepted block, mature reward and spend | G5 |
| Merge-set reward branches | Correct accepted reward ledger and PQ policy throughout | G5/G7 |
| Restart/partition/reorganization | Converged accepted state and restored-wallet spending | G7 |
| Fresh-node/wallet recovery | Correct funds with an explicit history/pruning boundary | G7 |
| Preserved B fixture | Released B artifacts for unchanged-node A checks | G6 prerequisite |

Separate local fixture, simulated network, physical hardware and public-network evidence. Missing or skipped required scenarios are not PASS. Record exact SHA and network/configuration digest; requalify affected packages when consensus, signer, serialization, policy or configuration changes.

## 6. Estimates and ownership

Subjective ranges cover changed handwritten code, tests and configuration. They exclude copied upstream code and the canonical verifier/signer/policy implementation already counted in Phase 1. These are neither commitments nor security ratings.

| Work group | Incremental LOC | Complexity /10 | Expected reliability after qualification /10 | Estimate confidence /10 |
|---|---:|---:|---:|---:|
| Identity/genesis/parameter manifests and deterministic checks | 400–900 | 7 | 9 | 5 |
| Reward integration and DAG/maturity fixtures | 450–1,000 | 8 | 9 | 5 |
| Bridge adaptation and hardware evidence harness | 250–650 | 6 | 9 | 5 |
| Network/reorg/sync/compatibility and resource qualification | 550–1,200 | 8 | 9 | 4 |
| **Phase-specific envelope** | **1,650–3,750** | **8** | **9** | **5** |

Hardware access and observation time are separate from LOC. Phase 1 owns class/policy code; this phase adds mining and multi-node qualification, avoiding duplicate estimates. Re-estimate after the reward-funded two-wallet slice and reuse review of PRs #18–#20.

The consensus/network owner closes P2-01–P2-04 and P2-07–P2-09; the mining integration owner closes P2-05/P2-06. One package owner assembles evidence when several contributors participate. No new organizational layer or generic upgrade framework is required.
