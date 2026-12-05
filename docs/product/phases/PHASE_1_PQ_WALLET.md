# Phase 1 — Shared PQ Payment Core and the Stage B Wallet

**Status:** Implementation plan; no runtime result is claimed.

**Release:** Stage B, with the same payment foundation retained for Stage A.

**Parents:** [Product scope](../QASPA_MVP.md), [acceptance](../MVP_ACCEPTANCE.md), [upgrade compatibility](../UPGRADE_COMPATIBILITY.md).

## 1. Required outcome

A user creates a PQ wallet, receives ordinary transparent payments and mining rewards, sends payments with correct fees and change, restarts the application, restores an encrypted backup on a clean installation, and spends the recovered funds. Transactions pass real consensus, ordinary mempool policy and P2P relay.

Implement the compact destination, signing contract, fee model and key storage here once. Stage A later assigns fresh destinations to invoices using these same components. B does not require invoice issuance, expiry or a receiver-unlinkability claim.

## 2. Source evidence and entry requirements

Inspected source: [master `66aef64f`][base]. Design proposal: [PR #19 at `3696ea16`][invoice-spec]. These are pinned observations; reconcile the implementation branch with the Phase 0 baseline before editing.

| Source | Observed gap and implementation consequence |
|---|---|
| [Address versions][addresses] | Direct `PubKeyMLDSA` uses a 1,312-byte public-key payload. Implement the frozen compact PQ destination; the current direct address is not that contract. |
| [Generic signer][signer] and [pending transactions][pending] | The ordinary signer holds 32-byte classical keys and calls `sign_with_multiple_v2`. Add explicit PQ input routing and full-signature requirements. |
| [Mass calculator][mass] and [generator][generator] | Signature estimation uses `1 + 64 + 1` bytes and a precomputed signature mass per input. Use actual approved PQ witness sizes and class costs. |
| [Mempool standardness][mempool] | Whole signature-script bounds use `MAX_SCRIPT_ELEMENT_SIZE`; nonstandard classes are rejected. VM success does not establish relay. |
| [Master account][master-account] | Anchor/delegation behavior and a direct Level 2 receive/change address exist. They do not implement ordinary compact PQ payments. |
| [Storage interface][storage-api] and [native persistence][wallet-storage] | Key/account stores, commit and export/import exist; native persistence writes with `File::create`. Prove atomic replacement and durability before exposing a new destination. |
| [Encrypted payload][payload] and [key variants][keydata] | Storage formats already have versions. Extend them with a typed payment-key record, rather than adding a database/framework. |
| [Address-set scanner][scan] and [RPC wrapper][rpc] | Address registration and `get_utxos_by_addresses` already provide a discovery path. Extend it with chain checks, completeness evidence and honest query-privacy limits. |

Phase 0 provides the proposed `docs/protocol/PQ_PAYMENT_V1.md` and `testing/fixtures/pq_payment_v1.json`, with a small schema/README. Its implementation-ready contract fixes identity, suite, signing context/preimage/mode, commitment, output/witness bytes and codec, with explicit resource candidates and calibration criteria. P1-03 measurements close the remaining resource values before the release freeze; they are not required before implementation can start. These are proposed artifacts, not claims of existing implementation. Address encoding and digest size must be decided together; do not assume the inherited codec, a candidate opcode or a proposed fixed script length is final.

Phase 2 consumes this phase's output builder for coinbase and supplies valid dev reward funding/maturity for integrated tests. Unit, storage and miner work can proceed in parallel against the frozen interface. Phase 3 consumes the same RPC/address fixtures. Required review findings affecting authorization, randomness or storage must be resolved before the corresponding release gate passes.

## 3. Work packages

### P1-01 — Implement the frozen compact PQ contract

**Depends on:** Phase 0 output/signing/address freeze.

**Touch:** [addresses][addresses], existing `crypto/txscript` classification/verifier integration and consensus validation call sites identified on the selected baseline; the shared fixture corpus.

1. Add one strictly decoded compact PQ address/output class and one builder/extractor for receive, change, rewards and later invoices.
2. Implement the selected commitment and spend verifier exactly. The payer needs the compact destination/hash, not the recipient's full public key; the spender provides the key and signature required by the contract.
3. Enforce the chain-bound signing domain and strict PQ policy across supported monetary paths. Wallet defaults alone cannot exclude legacy/classical bypasses.
4. Share public serialization and validation vectors with every released client. Keep test-only legacy allowances separate from release defaults.
5. Keep invoice IDs, labels, account identifiers and receiving purposes out of transaction bytes.

**Acceptance:** canonical address/output round trips and cross-client byte equality; real consensus accepts valid spends and rejects wrong chain, key, suite, version, context, signature and alternate encoding. B's resulting contract supports A without a new invoice opcode.

### P1-02 — Add ordinary PQ transaction signing

**Depends on:** P1-01 and selected signing/RNG APIs with explicit qualification requirements. Required independent review closes before release, not before writing the integration needed to test it.

**Touch:** [signer][signer], [pending transaction][pending], ordinary key/account lookup and the existing ML-DSA wrapper. A narrow PQ signer is sufficient; no plugin framework is needed.

1. Resolve each referenced UTXO to its approved script class and owned key record. Recompute the public-key commitment before signing.
2. Build the canonical preimage/context from the finalized transaction and trusted chain configuration; do not reuse the legacy generic sighash merely because it compiles.
3. Apply the selected hedged signing contract. RNG, decryption or unsupported-suite errors stop signing without a classical/deterministic fallback.
4. Require every input to satisfy the allowed authorization policy before submission. Partial-sign helpers cannot silently turn an unsupported input into success.
5. Locally verify the finished transaction, minimize secret copies and zeroize temporary secret material through the reviewed API.
6. Changing destination, amount, fee or network after confirmation invalidates that confirmation; confirm the replacement transaction explicitly.

**Acceptance:** ordinary and matured reward inputs spend through the public wallet path. Missing keys, mismatched commitments, RNG failure or altered finalized transactions cannot produce a successful send result. Public logs contain no secrets.

### P1-03 — Make relay, resources and fee estimates agree

**Depends on:** P1-01 and the Phase 0 resource envelope.

**Touch:** [mempool][mempool], [mass calculator][mass], [generator][generator], fee/dust logic and the selected node mass/sigop implementation.

1. Identify the compact PQ class from the referenced UTXO; apply its reviewed witness bound without globally increasing legacy bounds.
2. Replace classical size assumptions with class-specific complete witness estimates: public key, signature, push/length fields, sighash marker, outputs, change and any actual payload.
3. Check signed transaction mass/fees against the confirmed estimate. Unexpected excess requires a clear failure/rebuild, not an underpriced broadcast.
4. Calibrate verification costs on minimum supported hardware and keep wallet/node calculations consistent.
5. Handle send-all and change with bounded calculation, correct arithmetic and explicit dust policy; do not silently reduce the intended recipient payment.

**Acceptance:** test exact final bounds, not permanently copied proposal numbers. If 4,000/2,500 remains the chosen policy, the candidate roughly 3,739-byte PQ witness relays, 4,001 fails and legacy 2,501 still fails. Cover 1–7 PQ inputs, matured rewards, change/no-change, dust, insufficient funds and send-all. Serialized size, fee arithmetic and node mass agree.

### P1-04 — Persist ordinary PQ keys safely

**Depends on:** Phase 0's minimal key-record/backup contract; can start beside P1-01.

**Touch:** [keydata][keydata], [payload][payload], [storage interface][storage-api], [native persistence][wallet-storage], ordinary account records and [encryption][encryption].

Implement the small key-set export/import verification primitive here before exposing fresh keys. P1-06 later adds full funds/discovery restoration qualification; completing that later payment scenario is not a prerequisite for building this storage primitive.

1. Add a typed payment-key record distinct from master/delegation authority. Preserve stable owner/account association, exact chain, suite/output version, commitment and secret/key reference. Sensitive ownership mappings stay authenticated and encrypted.
2. Provide one fresh-key primitive for receive/change/reward use, reusable later for invoice purpose. No new HD derivation scheme or separate invoice wallet is needed.
3. Persist secret and recovery metadata and establish the declared independent backup coverage before returning a new address or using a fresh key for change/rewards. Local persistence alone cannot protect a new random change key when the device is lost.
4. Own the common bounded pre-backed key inventory here: generate a small random batch, commit it and verify an encrypted backup covering its keys before allocating them for receive/change/reward use. Consume the covered batch across normal operations without manual backup per payment. Allocation never reuses a destination reserved for another logical request; restoration with uncertain allocation state retains/scans the old batch and retires it from fresh allocation.
5. If no covered key is available and backup fails, stop the new-address/change/payout operation before exposure or broadcast with a clear batch-backup action. Existing addresses, funds, scanning and operations needing no new key remain usable. An old backup cannot cover a later independent batch.
6. Extend the existing storage boundary with the smallest atomic procedure for the selected native platform: encrypted temporary write, flush/sync, atomic replacement and directory synchronization where required. Preserve a known-good version across interruption.
7. Serialize allocation/commit through a single-writer boundary with safe retries. Do not expose an address after a failed commit or falsely successful backup acknowledgement.
8. Version only the data that changes. Unsupported versions fail without modifying the wallet; keep local purpose metadata small and avoid a general migration engine. Stage A reuses this inventory and adds invoice-specific reservation/journal fields.

**Acceptance:** terminate/restart at persistence/exposure/backup boundaries. Every exposed destination retains a recoverable key under the stated coverage guarantee. Take a batch backup, create fresh receive/change/reward destinations, simulate loss of the working copy and restore/spend all resulting funds from that backup. Pool exhaustion/backup failure cannot create unprotected change or payout destinations. Tampering, truncation, wrong password or unsupported version preserves a recoverable wallet. Review current encryption/KDF/nonce/secret ownership with applicable PR #20 evidence rather than assuming its existence means qualification.

### P1-05 — Complete ordinary payments and transaction status

**Depends on:** P1-02–P1-04.

**Touch:** [generator][generator], [pending transaction][pending], account receive/change methods and existing API/CLI surfaces.

1. Implement create/open/unlock, ordinary receive, balance/UTXOs, send, send-all and status through one backend path.
2. Select mature, eligible, owned PQ UTXOs on the expected chain. Reserve them during construction and reconcile competing sends.
3. Allocate durable, backup-covered fresh change keys through P1-04. B's transparent scope does not force address reuse or a manual backup on every send.
4. Confirm destination, amount, fee and network; report insufficient funds or policy failure before claiming submission.
5. Track constructed, submitted, observed, accepted, rejected and reorged results against actual node responses. A submission timeout is unknown, not an automatic second payment.
6. Reconcile retries by original transaction ID/outpoints. Release reservations according to a documented rejected/never-submitted outcome.

**Acceptance:** ordinary, multiple-input, change and send-all flows succeed through the user-facing entry point. Repeated submission does not duplicate a logical payment; unknown outcomes are reconciled before rebuilding.

### P1-06 — Close backup, restore and discovery

**Depends on:** P1-04–P1-05 and usable node UTXO queries.

**Touch:** [export/import][storage-api], [local storage][local-storage-api], [address-set scan][scan], UTXO processor and transaction records.

1. Define complete backup closure: every key that can receive/hold funds, account/key association, chain/suite/output identifiers, encryption/KDF metadata and required discovery state. A static seed export is not a backup of independently generated keys.
2. Reuse P1-04's already verified authenticated export/import primitive, format version and non-secret key-inventory coverage marker. This package adds full funds/discovery restoration evidence; it is not a prerequisite for P1-04's earlier key-set verification. Never mark keys created later as covered by an older backup.
3. Explain the selected backup failure domain. A second local file is not protection against losing the device.
4. Restore into a clean directory; discover the complete known address set, not only a deterministic gap window. Validate returned UTXOs against requested destinations and the selected chain.
5. Reconcile reconnect/restart/reorg without duplicate outpoints or phantom balances. Keep keys after spending so reorgs or later payments cannot strand funds.
6. Distinguish current-funds recovery from complete historical transaction reconstruction. State pruned-node/indexer limitations without implying that missing old history means missing spendable outputs.
7. Export watch-only public destinations/chain metadata without spending authority. Disclose that remote address queries and subscriptions reveal interests to the RPC operator.

**Acceptance:** a clean restore discovers and spends expected receive/change/reward outputs. Tampered or wrong-password backups fail safely. Stale backups report their coverage honestly. Repeated scans and reorgs converge to one record per outpoint; watch-only imports cannot sign.

### P1-07 — Expose a simple CLI/API flow

**Depends on:** P1-01, P1-05 and P1-06.

**Touch:** [wallet API][wallet-api], [RPC wrapper][rpc], selected CLI command bindings and only SDK bindings used by the first released client. Name exact binding files in the implementation PR.

1. Expose the complete workflow without test-only accounts or database edits; retain stable account identity and explicit supported address/suite/schema versions.
2. Verify exact chain/genesis identity on connection and before payment construction. Prefixes or generic network labels alone are insufficient; use the frozen network profile and address vectors.
3. Carry compact destinations through RPC, SDK serialization and notifications without truncation or implicit legacy conversion.
4. Return actionable locked-key, unsupported output/account/network and connection errors.
5. Keep B's create/receive/send/recover flow ordinary. It needs no invoice onboarding, scan secret or Stage A account. Future invoice payments use this same builder.

**Acceptance:** a clean installation completes the documented commands without internal helpers or a dummy faucet. Supported clients round-trip the public vectors. Wrong-network or unsupported destinations stop before signing.

### P1-08 — Demonstrate the mined-funding money path

**Depends on:** P1-01–P1-07 and Phase 2's valid dev PQ coinbase/maturity fixture. This shared dependency does not require finishing all physical hardware configurations first.

**Touch:** existing integration harness; proposed `testing/integration/src/pq_money_path.rs` and test fixtures if that harness location is selected.

1. Build actual node/wallet binaries at the tested SHA; record arguments, network/genesis manifest, versions and prerequisites.
2. Start two independent dev nodes under normal planned B transaction policy. Explicit dev mining/maturity settings must not override PQ authorization or ordinary relay.
3. Mine valid PQ rewards and wait for maturity. A classical faucet, in-memory balance or direct UTXO database insertion cannot supply qualifying funding.
4. Execute the scenario below; retain transaction bytes/IDs, outpoints, expected balances, node acceptance and recovery logs.
5. Missing binaries, peers, mature funding or RPC capabilities fail the test with diagnostics. Phase 2/3 extend this result to physical ASICs, three-node/reorg topology, services and deployment.

## 4. Required integrated scenario

| Step | Operation | Expected evidence |
|---|---|---|
| 1 | Create payer and recipient through the ordinary client | Exact B network and approved payment keys |
| 2 | Mine/mature PQ funding | Accepted coinbase, immature-spend rejection and mature UTXO |
| 3 | Send to compact destination with fresh change | Final bytes, correct output classes, exact amount and fee |
| 4 | Observe both nodes | Normal-policy admission, relay and accepted inclusion agree |
| 5 | Spend recipient output | Second valid PQ payment; correct balance/change arithmetic |
| 6 | Restart nodes/wallets | Keys, reservations and status reconcile |
| 7 | Restore recipient backup on a clean installation | Expected unspent outputs found and spent |
| 8 | Exercise controlled reorg/reconnect | No duplicate outpoints, lost keys or phantom balances |
| 9 | Try wrong-chain/signature/version/classical fallback cases | Rejection by the required real boundaries |
| 10 | Publish scoped evidence | Exact SHA, commands, environment, logs/artifacts and gate result |

## 5. Completion and simplicity

G2–G4 require actual consensus, relay and recovery evidence. This slice contributes to G5/G7; it does not replace hardware, full multi-node, service or launch qualification. Resolve required review findings before marking the affected gate PASS.

Hand Phase 2 one compact reward output builder and covered payout keys, Phase 3 consistent RPC/address/state fixtures, and Phase 4 stable payment keys, the bounded backed-up inventory, durable allocation and honest coverage. Count this shared work once; Phase 4 adds invoice reservations and recovery semantics rather than another key-pool implementation.

One selected native CLI target is the first deliverable. Additional mobile/browser storage guarantees, hardware wallets, distributed multi-device issuance and new deterministic PQ derivation are separate work. Do not add a generic plugin framework, new database, event-sourcing platform or migration engine to make a single ordinary wallet path work.

## 6. Estimates

Changed handwritten implementation plus focused tests/configuration; excludes copied upstream code, generated bindings and dependency churn. Each package includes its own focused tests; P1-08 counts integrated scenario work only. Re-estimate after contract/storage prototypes.

Scores are subjective: reliability assumes correct implementation and required review; confidence is scope/estimate confidence; complexity measures difficulty. They are not measured production security.

| Package | LOC | Complexity /10 | Reliability /10 | Confidence /10 |
|---|---:|---:|---:|---:|
| P1-01 compact contract | 550–1,050 | 9 | 9 | 6 |
| P1-02 signer | 350–700 | 8 | 9 | 6 |
| P1-03 relay/fees | 400–800 | 8 | 9 | 6 |
| P1-04 durable keys and covered inventory | 650–1,250 | 8 | 9 | 6 |
| P1-05 payment workflow | 400–850 | 7 | 8.5 | 6 |
| P1-06 backup/discovery | 450–900 | 8 | 9 | 5.5 |
| P1-07 CLI/API | 250–550 | 6 | 8.5 | 6 |
| P1-08 integrated qualification | 450–900 | 8 | 9 | 5 |
| **Phase envelope** | **3,500–7,000** | **8.5** | **9 conditional** | **5.5** |

These estimates are shared foundation work, not additional to an earlier combined B+A total. Stage A estimates exclude this implementation.

[base]: https://github.com/qaspa-org/qaspa/tree/66aef64f3830a4b5bdc5431bdf27c54f59c43fca
[invoice-spec]: https://github.com/qaspa-org/qaspa/blob/3696ea1683149d370ec1a84a90e84235a77f0592/docs/plans/PQ_STEALTH_RECEIVE_V1.md
[addresses]: https://github.com/qaspa-org/qaspa/blob/66aef64f3830a4b5bdc5431bdf27c54f59c43fca/crypto/addresses/src/lib.rs
[signer]: https://github.com/qaspa-org/qaspa/blob/66aef64f3830a4b5bdc5431bdf27c54f59c43fca/wallet/core/src/tx/generator/signer.rs
[pending]: https://github.com/qaspa-org/qaspa/blob/66aef64f3830a4b5bdc5431bdf27c54f59c43fca/wallet/core/src/tx/generator/pending.rs
[mass]: https://github.com/qaspa-org/qaspa/blob/66aef64f3830a4b5bdc5431bdf27c54f59c43fca/wallet/core/src/tx/mass.rs
[generator]: https://github.com/qaspa-org/qaspa/blob/66aef64f3830a4b5bdc5431bdf27c54f59c43fca/wallet/core/src/tx/generator/generator.rs
[mempool]: https://github.com/qaspa-org/qaspa/blob/66aef64f3830a4b5bdc5431bdf27c54f59c43fca/mining/src/mempool/check_transaction_standard.rs
[master-account]: https://github.com/qaspa-org/qaspa/blob/66aef64f3830a4b5bdc5431bdf27c54f59c43fca/wallet/core/src/account/variants/mldsa_master.rs
[storage-api]: https://github.com/qaspa-org/qaspa/blob/66aef64f3830a4b5bdc5431bdf27c54f59c43fca/wallet/core/src/storage/interface.rs
[wallet-storage]: https://github.com/qaspa-org/qaspa/blob/66aef64f3830a4b5bdc5431bdf27c54f59c43fca/wallet/core/src/storage/local/wallet.rs
[local-storage-api]: https://github.com/qaspa-org/qaspa/blob/66aef64f3830a4b5bdc5431bdf27c54f59c43fca/wallet/core/src/storage/local/interface.rs
[payload]: https://github.com/qaspa-org/qaspa/blob/66aef64f3830a4b5bdc5431bdf27c54f59c43fca/wallet/core/src/storage/local/payload.rs
[keydata]: https://github.com/qaspa-org/qaspa/blob/66aef64f3830a4b5bdc5431bdf27c54f59c43fca/wallet/core/src/storage/keydata/data.rs
[scan]: https://github.com/qaspa-org/qaspa/blob/66aef64f3830a4b5bdc5431bdf27c54f59c43fca/wallet/core/src/utxo/scan.rs
[rpc]: https://github.com/qaspa-org/qaspa/blob/66aef64f3830a4b5bdc5431bdf27c54f59c43fca/wallet/core/src/rpc.rs
[encryption]: https://github.com/qaspa-org/qaspa/blob/66aef64f3830a4b5bdc5431bdf27c54f59c43fca/wallet/core/src/encryption.rs
[wallet-api]: https://github.com/qaspa-org/qaspa/tree/66aef64f3830a4b5bdc5431bdf27c54f59c43fca/wallet/core/src/api
