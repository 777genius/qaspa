# Qaspa Genesis v1: PQ one-time receive invoices and privacy architecture

**Status:** Proposed protocol design for review; not yet implemented, frozen or independently audited.  
**Owner-selected privacy target:** receiver unlinkability with transparent amounts.  
**Canonical repository:** `qaspa-org/qaspa`.  
**Baseline:** monorepo after `d32b0316c63b20b87f9bd3341f498c777317cc72`.  
**Scope:** Rust consensus, ML-DSA wallet/CLI, explorer, REST API, indexer, socket, mining pool, faucet and E2E.

---

## 0. Executive decision and correction to the earlier draft

The earlier draft proposed putting an ML-KEM ciphertext and encrypted discovery note in every one-time invoice payment. After comparing the exact interaction model with the current Qaspa code and restored services, that is unnecessarily complex for **interactive one-time invoices**.

**Recommended Genesis v1: a one-time ML-DSA key-hash invoice. Do not require ML-KEM for this mode.**

The recipient generates a fresh ML-DSA keypair per invoice and shares only a 32-byte, network- and suite-bound hash of the public key with the payer. The chain output pays to that hash. The public key is revealed only when the output is spent; consensus checks the hash and the ML-DSA signature.

This is the PQ analogue of a pay-to-public-key-hash output, not a classic non-interactive Diffie-Hellman stealth-address scheme. It provides receiver unlinkability against chain-only observers when each invoice is unique and delivered privately. It does **not** provide anonymity against the payer, amount privacy, sender anonymity, network privacy, or unlinkability after graph-clustering information is available.

Why this is the better MVP:
- No custom ML-DSA key tweaking (ML-DSA has no simple secp256k1-style additive public-key tweak).
- No ML-KEM keypair/ciphertext, KDF, AEAD or encrypted note in every payment.
- No long QR containing a 1,184-byte KEM public key plus a 1,312-byte ML-DSA public key.
- The invoice is compact (32-byte key hash plus version/network/optional amount and expiry).
- The on-chain output is compact and can be designed to fit the existing 150-byte coinbase script limit.
- The same output type can be used by solo miners, pool payouts and faucet claims.
- Wallet detection is deterministic by matching the invoice hash; no ECDH scan key or view-tag API is required.

**Do not market this as a reusable static stealth address.** It is a single-use PQ receive invoice. A reusable payment code is a later wallet/application feature and needs a separate design.

---

## 1. Product guarantee and threat model

### 1.1 Guarantee in v1

For each payment, the recipient creates a fresh one-time ML-DSA keypair. Only a domain-separated hash of the public key is placed on-chain. An ordinary chain observer sees independent opaque hashes, not a stable recipient public key.

When the recipient spends, the public key is revealed in the spend witness. The chain can then verify:
1. the public key hashes to the output's committed key hash;
2. the ML-DSA signature is valid for the transaction sighash.

A fresh public key per invoice prevents direct reuse of the same receiving key hash across payments. The recipient's persistent wallet identity is not embedded in the output.

### 1.2 What v1 does not guarantee

- The payer knows the invoice it pays and can associate it with the recipient.
- If an invoice is posted publicly (website, social media, donation page), observers can associate the resulting output with that public posting.
- Amounts, inputs, transaction timing, block inclusion and transaction graph remain public.
- Spending and consolidating multiple outputs can create graph correlations.
- RPC, indexer, pool, faucet or network operators may learn which invoices a wallet queries or uses.
- This is not protection against a compromised endpoint, malware or leaked wallet backup.
- It does not hide miner/worker identity or pool payout metadata.
- It does not provide Monero-like sender anonymity or confidential transactions.

Correct launch language: **“post-quantum one-time receive invoices with receiver unlinkability and transparent amounts.”** Avoid “fully anonymous”, “untraceable”, “confidential transactions” or “network-private”.

### 1.3 Threat model

Consider:
- passive chain observer with all blocks and transaction history;
- future quantum-capable chain analyst;
- payer who receives an invoice;
- malicious RPC/indexer/explorer/pool operator;
- attacker submitting malformed scripts, keys or signatures;
- compromised scan/query infrastructure;
- wallet backup theft.

The payer is not hidden from itself. Receiver unlinkability is against public observers who do not know the private invoice exchange.

---

## 2. Exact v1 construction

### 2.1 Key generation

For every invoice, wallet:
1. Generates a fresh ML-DSA keypair using the frozen v1 parameter set and a cryptographically secure RNG.
2. Computes a 32-byte key hash using a domain-separated, canonical encoding.
3. Stores the ML-DSA private key encrypted in wallet storage, associated with invoice ID and network.
4. Exports an invoice containing the public key hash, not the public key or private key.
5. Marks the invoice as issued and never intentionally reuses it.

Candidate key-hash definition:

`key_hash = H("QASPA-PQ-RECEIVE-V1" || network_id || suite_id || canonical_encode(pk_mldsa))`

- `H` must be a reviewed 256-bit hash already available in the Qaspa cryptographic stack or explicitly selected before protocol freeze.
- The exact byte encoding, length prefixes, network ID encoding and suite ID are normative.
- Do not concatenate ambiguous variable-length values.
- No additional blinding nonce is required for the basic key-hash construction because the ML-DSA public key is freshly generated and high entropy. If cryptographic review requires a salted commitment, the salt must be part of the invoice and spend witness and its benefit must be demonstrated; do not add it by intuition.
- The hash is a commitment to the one-time verification key, not a recipient identity.

### 2.2 Address and invoice

The invoice encodes:
- protocol magic;
- invoice format version;
- Qaspa network ID;
- output type / address version;
- cryptographic suite ID (including ML-DSA parameter set and hash profile);
- 32-byte key hash;
- optional requested amount;
- optional expiry time (wallet/pool policy, not consensus);
- optional invoice ID / label metadata;
- checksum.

Use a compact Qaspa-specific Bech32m or equivalent versioned URI. Exact HRP and binary encoding must be frozen with the Qaspa network identity. Reject wrong network, unknown suite, malformed lengths and unsupported versions. No silent fallback to legacy Schnorr or a normal BIP32 address.

The invoice should be small enough for ordinary QR scanning. A 32-byte hash plus metadata is far smaller than an invoice carrying both ML-KEM-768 and ML-DSA public keys. Test actual URI/QR sizes on supported scanners before finalizing the encoding.

The payer receives only the invoice. It does not need the ML-DSA public key and must not be given any private key material.

### 2.3 On-chain output

Introduce a dedicated consensus output/script type, tentatively named `PQ_KEY_HASH_V1`, containing:
- output type/version;
- suite ID;
- 32-byte key hash.

The exact `ScriptPublicKey` version/opcode encoding is an implementation decision to be fixed in the consensus spec. Do not overload the generic `ScriptHash` type unless consensus enforces the exact Qaspa PQ spend template. A generic script hash may commit to arbitrary legacy scripts and is not by itself a PQ guarantee.

The output's public script is intentionally compact. It should fit the current coinbase script limit of 150 bytes, but this must be verified against the actual serializer and miner template code with an executable test. Do not claim the coinbase issue is fixed until that test passes.

### 2.4 Spend witness

When spending, the wallet supplies:
- canonical ML-DSA public key;
- ML-DSA signature over the Qaspa transaction sighash;
- any narrowly required version/suite data if not already unambiguously committed in the output.

Consensus:
1. Parses the dedicated PQ key-hash output type.
2. Rejects unsupported suite/version and malformed key/signature lengths.
3. Recomputes `key_hash` from the revealed public key, network ID and suite ID.
4. Requires exact equality with the UTXO's committed hash.
5. Verifies ML-DSA signature using the selected suite.
6. Charges correct mass for the serialized witness and signature verification.
7. Rejects Schnorr/ECDSA fallback for this output type.

The sighash must commit to all relevant transaction fields, input index, previous UTXO context, script version and suite ID using canonical domain separation. Confirm the current Qaspa sighash implementation already commits to the previous script and cannot be confused across networks or signature suites; add an explicit domain separation if needed.

### 2.5 Why no ML-KEM in this v1 invoice

In the interactive invoice model, the recipient already gives the payer a unique invoice. The wallet already knows the corresponding private key and key hash. It can recognize the payment by matching that hash. There is no unknown static recipient key to discover and no secret metadata that must be delivered to the recipient.

Adding ML-KEM here would:
- increase invoice size by a 1,184-byte public key;
- add a 1,088-byte ciphertext to each output;
- add KEM key lifecycle, decapsulation, KDF, AEAD, nonce and error-handling code;
- create more wallet backup state;
- add consensus payload/mass and indexer complexity;
- not improve receiver unlinkability for an invoice already delivered privately.

ML-KEM is relevant to a future non-interactive reusable payment-code/stealth protocol, where a sender must create a recipient-discoverable payment without obtaining a fresh invoice. That is a different problem and needs a separate proof and threat model.

---

## 3. Invoice lifecycle and reuse safety

### 3.1 State machine

Wallet invoice states:
- `created`: keypair generated and persisted;
- `issued`: invoice exported/shared;
- `observed`: matching output detected;
- `confirmed`: output is in accepted chain state;
- `spent`: output is spent;
- `expired`: invoice no longer offered for new payments;
- `reorged`: previously observed/confirmed output was removed by a reorg and must be rescanned.

Expiry is a wallet/pool policy, not a consensus validity rule. A late payment to an expired invoice remains valid on-chain and must remain recoverable. Do not delete the private key merely because the invoice expired or was marked paid.

### 3.2 Duplicate invoice use

Consensus should not require a global uniqueness database for key hashes. A repeated output to the same key hash is still spendable, but it links payments and defeats the one-time privacy intent.

Wallet and pool MUST:
- generate a new keypair/hash for each invoice;
- warn on duplicate/reused invoice import;
- track all UTXOs associated with a key hash;
- retain the private key until every associated UTXO is spent and reorg safety windows are satisfied;
- never lose funds if a payer accidentally pays the same invoice twice;
- make pool invoice consumption idempotent and transactional.

Do not reject duplicate key hashes at consensus unless a separate protocol-level uniqueness rule is justified; it would add state and complexity without being necessary for basic spend safety.

### 3.3 Backup and recovery

Wallet backup must preserve:
- all one-time ML-DSA private keys or sufficient secure seed material to reproduce them;
- invoice key hashes and invoice IDs;
- suite/network/version metadata;
- invoice lifecycle and associated outpoints;
- wallet encryption and KDF metadata.

A restore on a clean machine must rediscover all historical unspent invoice outputs and spend them. Test restoration after a chain reorg and after an invoice has expired.

A watch-only wallet can monitor a list of public invoice hashes without spend keys. It must be clear that the watch-only party learns incoming amounts/timing but cannot spend.

---

## 4. Privacy and scanning architecture

### 4.1 Local matching

For v1, the wallet scans outputs against its known invoice key hashes. It does not need a view tag, scan secret or KEM decapsulation.

Preferred privacy:
- self-hosted Qaspa node and local RPC;
- wallet matches relevant output types locally;
- public explorer never receives wallet private keys.

If the wallet asks a remote node or API for UTXOs by invoice hash, that service learns which invoice the wallet is interested in. The invoice hash is public data, not a secret, but the query creates a wallet-to-payment association at the service layer.

Therefore:
- do not send private keys or scan secrets to RPC/API;
- document the metadata leakage of remote address/hash queries;
- prefer local full-node scanning for high privacy;
- if remote scanning is supported, consider batched requests or downloading public block/output data and matching locally;
- do not claim network-layer privacy.

### 4.2 No public view-tag scan API for v1

The restored API currently has `GET /stealth/scan?view_tag=...`, and indexer stores view tags, ephemeral keys and destination public keys for the old secp256k1 stealth format. This query can expose a stable wallet scanning hint to the API operator and is not needed for one-time key-hash invoices.

For the new PQ invoice output:
- no view tag is required;
- no private scan key exists;
- no API endpoint should accept a secret or infer wallet ownership;
- public endpoints may expose opaque output type, key hash, amount, outpoint and block status;
- any lookup by key hash must be documented as observable by the API operator.

Keep legacy ECDH view-tag routes separate and disabled for PQ mainnet unless explicitly retained as a testnet/legacy feature.

---

## 5. Reusable payment codes: what can be added later?

### 5.1 What can be added without a consensus change

A later wallet/application release can offer reusable payment convenience while continuing to use the exact same `PQ_KEY_HASH_V1` output:
- recipient pre-generates a batch of one-time ML-DSA invoices;
- a private authenticated channel or payment-code service distributes one unused invoice to each payer;
- each payment still uses a fresh key hash and the same on-chain output type;
- no new consensus output or spend rule is needed.

For mining pools, the wallet can export a batch of one-time invoice hashes/public descriptors. The pool consumes one per payout and the wallet retains the corresponding private keys. This is the recommended pool integration path for the first privacy-capable pool release.

However, a public static payment code that lets any sender independently derive a fresh ML-DSA one-time public key without recipient interaction is **not solved** by this v1. Do not claim otherwise.

### 5.2 What likely requires a consensus upgrade / hard fork

A fully non-interactive KEM-based stealth output may require a new on-chain ciphertext/payload or new output derivation semantics. Old nodes must understand and validate the new output and spend. Assume a hard fork unless compatibility with the exact old Qaspa consensus rules is formally demonstrated.

Confidential amounts require new amount commitments, range/balance proofs, supply-conservation validation, fee and UTXO semantics. Assume a hard fork.

### 5.3 Upgrade policy

Before Genesis:
- reserve explicit output/script versioning;
- define unknown-version behavior (fail closed);
- define network-specific activation and version negotiation;
- freeze v1 hash/suite IDs and serialization;
- document how future output types are activated;
- define old-node behavior and wallet migration policy;
- do not promise that confidential amounts or KEM-stealth can be added without a hard fork.

---

## 6. Existing Qaspa code: what must be retired or adapted

### 6.1 Existing Rust stealth

Current `crypto/stealth` uses secp256k1 ECDH, view tags and a secp256k1 public-key tweak. `wallet/core/src/account/variants/stealth.rs` derives an ECC one-time spend key; `stealth_signer.rs` signs with Schnorr.

This is not PQ-safe. It must not be enabled on Qaspa mainnet or marketed as post-quantum. Preserve the code for historical/testnet compatibility if useful, but introduce a distinct output/script version for PQ key-hash invoices. Never reinterpret old script version 16 as the new PQ format.

### 6.2 Existing ML-DSA master/delegation strategy

The current `docs/PRIVACY_AND_QUANTUM_STRATEGY.md` and `docs/plans/PRIVACY_STRATEGY.md` contain a “Master & Commander” approach that delegates daily spending to Schnorr/ECC keys. That is not a full post-quantum spend guarantee: a quantum attacker can break the delegated ECC spend path. One-time ECC keys and hiding a master public key do not make the funds quantum-resistant.

For the Qaspa PQ mainnet promise:
- ML-DSA must authorize every spend of PQ-protected outputs;
- master/delegation may manage wallet policy or authorize only other PQ-safe capabilities;
- no Schnorr/Ed25519 delegation can be used to spend funds advertised as PQ-safe;
- any legacy ECC path must be explicitly segregated and not receive PQ protection claims.

The older strategy documents must be marked as historical/non-normative where they conflict with this decision.

---

## 7. Ecosystem integration — mandatory plan, not optional follow-up

The new monorepo restores services under `services/`. All of them must use the same output type, network ID, suite ID and address/invoice contract. Do not treat the Rust wallet as the whole product.

### 7.1 Rust consensus, crypto and wallet

- Add dedicated PQ key-hash output type and canonical serialization.
- Verify key-hash + ML-DSA signature in consensus.
- Ensure no arbitrary ScriptHash redeem path can bypass PQ enforcement.
- Use the compact output for coinbase; verify actual serialized size against the 150-byte coinbase limit.
- Add PQ account/invoice creation to native CLI; do not make Flutter a Genesis dependency.
- Implement UTXO discovery, send/change, fee/mass estimation, backup/restore and reorg handling.
- Keep current secp256k1 stealth script version separate and disabled for PQ mainnet.
- Add consensus vectors, fuzzing and cross-node E2E.

### 7.2 Explorer — `services/explorer`

Existing explorer has `stealth-scanner.ts`, stealth routes and UI for the old ECDH/view-tag format.

Required:
- add a typed renderer for `PQ_KEY_HASH_V1`;
- display it as an opaque one-time PQ output, with amount and transaction metadata transparent;
- do not display a claimed recipient identity or a reusable address history;
- do not reuse the old ECDH scanner for the new output;
- keep legacy/testnet display separate by output version;
- never ask users for ML-DSA private keys or invoice backup;
- explain that amounts and transaction graph are public.

### 7.3 REST API — `services/api`

Existing API has stealth routes:
- `/blocks/{hash}/view-tags`;
- `/stealth/outputs`;
- `/stealth/scan?view_tag=...`;
- `/stealth/stats`.

For PQ invoice outputs:
- add versioned output DTO fields: output type, suite ID, key hash, amount, outpoint, block status;
- do not accept scan private keys;
- do not provide an endpoint that claims ownership;
- any key-hash lookup must document query metadata leakage;
- rate-limit and bound all queries;
- keep old ECDH routes segregated and do not expose them as PQ stealth.

### 7.4 Indexer — `services/indexer`

Existing `stealth_enricher.py` parses script version 16 into view tag, ephemeral public key and destination public key.

Required:
- add a separate parser for the new PQ key-hash script version;
- index key hash, suite, output type, amount, txid, output index, block/DAA and spent/reorg state;
- do not attempt ECDH or KEM decryption;
- do not store wallet ownership or private scan data;
- make reorg rollback deterministic and idempotent;
- add migration and fixtures for both legacy and PQ output types;
- preserve unknown versions as opaque records or reject indexing according to a documented forward-compatibility rule; never misparse them as version 16.

### 7.5 Socket service — `services/socket`

- Broadcast only public block/transaction/output events.
- Do not support private wallet subscriptions that reveal invoice hashes by default.
- If a future wallet subscription exists, document that the socket operator can correlate the subscriber with the invoice.
- Keep event schemas versioned and avoid leaking local invoice labels.

### 7.6 Mining pool — `services/pool`

The restored pool is important to the ecosystem but is not currently production-qualified. Its README advertises `qs1`/ `qstest1` stealth payouts and `STEALTH_PAYOUTS_ENABLED=true`; source uses secp256k1 ECDH and Schnorr-compatible output derivation. Do not reuse this path for PQ mainnet.

Recommended PQ pool payout design:
- miner wallet generates a batch of one-time PQ invoices;
- miner uploads only public invoice descriptors/hashes to the pool;
- pool stores no spend private keys;
- each payout consumes one unused invoice;
- pool atomically reserves/consumes invoices and uses idempotency keys to prevent duplicate payouts;
- wallet retains private keys and matches received UTXOs locally;
- pool supports refill before the invoice queue is exhausted;
- invoice expiry is advisory; late payouts remain spendable;
- no invoice is reused intentionally;
- pool payout E2E verifies actual accepted Qaspa transaction and miner wallet receipt.

The existing pool package has unit and E2E commands, but its workflow is manual; monorepo docs report known target-formula failures and no live mining/payment qualification. The restored pool's existence does not prove production readiness. Keep the old secp stealth payout mode disabled for PQ mainnet.

### 7.7 Faucet — `services/faucet`

- Keep faucet development/testnet-only until its placeholder key derivation is replaced and reviewed.
- Add support for one-time PQ invoice outputs only after the node/wallet spend path is complete.
- Faucet must never accept or store user private keys.
- Rate limits, CAPTCHA and idempotency remain application concerns, not consensus privacy.
- Add a faucet-to-PQ-wallet E2E; no mainnet funding before independent review.

### 7.8 E2E and CI — `services/e2e-tests` and root workflows

- Add cross-service fixtures for PQ invoice serialization and script parsing.
- Add full E2E: create invoice → pay → mine/accept → index → API/explorer display → wallet match → spend → restore → spend again.
- Add pool batch invoice payout E2E and faucet testnet claim E2E.
- Verify no service treats script version 16 as PQ.
- Run root Rust CI and each service workflow; note the monorepo guide says pool/faucet workflows are manual and explorer/API CI is not full live-node E2E.
- Do not treat component unit tests or the migration PR's 4 workflows/12 jobs as mainnet qualification.

### 7.9 Ecosystem consistency

One canonical contract must be shared across Rust, CLI, WASM, Go API, Python indexer/socket, React explorer, TypeScript pool and faucet:
- network ID and address prefix;
- output type/version;
- ML-DSA suite ID;
- key-hash domain and canonical serialization;
- coinbase maturity and accepted/reorg semantics;
- transaction mass/fee rules;
- invoice lifecycle and duplicate handling.

Generate cross-language test vectors from the Rust reference implementation. TypeScript/Go/Python must not independently invent cryptographic serialization.

---

## 8. Performance and size implications

- Invoice: roughly 32-byte key hash plus compact metadata; practical QR is feasible.
- On-chain output: roughly 32-byte hash plus script framing; much smaller than direct ML-DSA public-key output.
- Spend witness: reveals the ML-DSA public key and signature. For ML-DSA-44, public key is 1,312 bytes and signature is 2,420 bytes, plus encoding and sighash bytes.
- Confirmation speed is not automatically reduced by the signature-size ratio; bandwidth, storage, mempool and signature verification cost do increase.
- Wallet matching is a hash comparison over known invoices, not a KEM decapsulation or ECDH operation.
- Pool batch payouts can combine multiple distinct invoice outputs in one transaction, subject to normal transaction mass/fee limits.

Required benchmarks:
- one and multiple PQ inputs per transaction;
- ML-DSA-44 vs ML-DSA-65 if parameter set is still open;
- exact signed transaction mass vs wallet estimate;
- block propagation with 1/10/100 PQ spends;
- mempool memory and validation CPU;
- coinbase payout template size and maturity;
- local wallet scan vs remote RPC query behavior.

---

## 9. Security and acceptance criteria

### Cryptographic
- Pinned FIPS 204 ML-DSA implementation and known-answer tests.
- Public-key canonical encoding and exact suite binding.
- Domain-separated key hash with network ID and output type.
- Hash collision/preimage assumptions reviewed.
- Fresh keypair per invoice, secure RNG, encrypted key storage and zeroization review.
- No custom ML-DSA arithmetic or ad hoc public-key tweak.
- No Schnorr/ECDSA fallback for PQ output.
- Side-channel and malformed key/signature tests.

### Consensus
- Valid key-hash output accepted.
- Wrong network/suite/version rejected.
- Revealed key whose hash mismatches UTXO rejected.
- Invalid ML-DSA signature rejected.
- Schnorr/ECDSA witness rejected.
- Generic ScriptHash cannot bypass the PQ-only template.
- Oversized public key/signature/witness rejected before unbounded work.
- Exact transaction mass and fee accounting.
- Compact coinbase output accepted by miner template and all nodes.
- Double-spend, reorg, mempool replacement and multi-node agreement tested.

### Wallet
- Generate invoice and persist private key before export.
- Duplicate invoice use warns but does not lose funds.
- Expiry does not delete key or invalidate a late on-chain payment.
- Backup/restore rediscovers historical UTXOs and spends them.
- Watch-only invoice-hash monitoring cannot spend.
- Remote RPC metadata leakage documented.
- Reorg returns invoice/output to recoverable state.

### Ecosystem E2E
1. Recipient CLI generates invoice.
2. Payer imports invoice and creates PQ key-hash output.
3. Node accepts and propagates the transaction.
4. Indexer records the output without attempting to identify the owner.
5. Explorer displays an opaque PQ output and transparent amount.
6. Wallet detects it locally.
7. Recipient spends with ML-DSA.
8. Other nodes accept the spend; no classical fallback.
9. Restore wallet on a clean profile and spend another invoice output.
10. Pool pays a miner using a batch invoice and the miner receives it.
11. Faucet pays a testnet invoice.
12. Reorg and duplicate invoice scenarios preserve funds and state.

No missing binary, skipped test, mock-only path or warning-only propagation result counts as PASS.

---

## 10. What can be upgraded later?

| Later feature | Can it reuse v1 output? | Expected upgrade |
|---|---|---|
| Reusable payment convenience using pre-generated one-time invoices | Yes | Wallet/application update; no consensus change |
| Batch invoice distribution to pool | Yes | Pool/wallet service update |
| Better local scanning and watch-only UX | Yes | Wallet/API update |
| Static non-interactive PQ payment code using a new KEM payload on-chain | Not necessarily | New output version; likely consensus hard fork |
| Confidential amounts / range proofs | No | Assume hard fork |
| Sender anonymity / global UTXO membership proofs | No | Major consensus upgrade; likely hard fork |
| Network-layer privacy | Mostly separate | Node/network policy and coordination; does not hide chain graph |

This is why v1 uses a dedicated versioned output type and strict suite binding. The output type should not be overloaded later. New consensus semantics get a new version and explicit activation.

---

## 11. Comparison with external designs

- **ERC-8441** uses ML-KEM-768 to protect the stealth announcement/receiver-discovery layer, but spending remains secp256k1 ECDSA. It is a useful reference for PQ announcement privacy, not a drop-in design for Qaspa's mandatory PQ spending.
- **BIP-352 Silent Payments** provides reusable static payment codes without on-chain notifications, but relies on secp256k1 ECDH and additive public-key tweaks. It is not post-quantum and cannot be copied directly for ML-DSA.
- **BIP-47 payment codes** demonstrate reusable payment-code UX and the notification trade-offs, but are not a PQ stealth construction.
- **NIST FIPS 203** standardizes ML-KEM; **FIPS 204** standardizes ML-DSA. KEM security does not automatically provide authentication, replay protection, recipient-key anonymity or protocol context binding.
- **RFC 9936** warns not to use ML-KEM intermediate values directly and recommends scheme-specific key use and side-channel protections.
- **RFC 9958** emphasizes that KEM output alone does not authenticate parties or prevent replay; protocol context binding and a KDF are needed when a KEM is used.

The simple one-time invoice deliberately avoids KEM because the payer already receives a fresh invoice. A future static code needs a separate design and proof.

---

## 12. Decisions and open questions

### Proposed v1 decisions
- Privacy mode: receiver unlinkability against chain-only observers.
- Amounts: transparent.
- Receive mechanism: one-time ML-DSA key-hash invoice.
- On-chain output: dedicated PQ key-hash script.
- Spend: ML-DSA only.
- KEM: not used in v1 invoice flow.
- Current secp256k1 stealth v16: legacy/test-only, not PQ mainnet.
- Mining rewards: compact transparent PQ key-hash output.
- Pool payouts: batch one-time invoices.
- Static non-interactive payment codes: later, separate protocol.
- Confidential amounts: future consensus upgrade; assume hard fork.

### Freeze before Genesis
- ML-DSA parameter set and suite ID.
- Key-hash algorithm and canonical serialization.
- Network ID and address HRP.
- Script version/opcode and witness format.
- Transaction sighash domain separation.
- Coinbase script size and maturity behavior.
- Fee/mass and P2P limits.
- Invoice URI and lifecycle semantics.
- Pool batch invoice API.
- Explorer/indexer/API output contracts.
- Old-node and future activation behavior.

### Explicit no-go items
- Do not call current secp256k1 stealth PQ-safe.
- Do not use ML-DSA master delegation to Schnorr keys for PQ-protected funds.
- Do not add ML-KEM to every one-time invoice without a demonstrated need.
- Do not reuse invoice keys for multiple recipients/payments.
- Do not expose scan keys or wallet private keys to services.
- Do not claim a reusable static PQ stealth address is solved.
- Do not claim confidential amounts or sender anonymity.
- Do not enable pool/faucet mainnet payouts before their own live E2E and security review.

**Final recommendation:** Freeze the compact one-time ML-DSA key-hash invoice as the Genesis v1 receiver-unlinkability primitive, subject to independent cryptographic review. It is simpler than the earlier ML-KEM-per-invoice draft, fits the existing coinbase size constraint in principle, integrates naturally with solo mining and pool batch payouts, and leaves room for future wallet-level payment codes. A future fully non-interactive KEM stealth protocol or confidential amounts may still require a new consensus output version and hard fork; do not promise otherwise.



## 13. Research references and interpretation

- **NIST FIPS 204 — ML-DSA:** https://csrc.nist.gov/pubs/fips/204/final  
  Defines the standardized signature primitive used for spend authorization. NIST posted an errata note on 2026-07-31; the implementation must review the current errata before freezing the v1 suite.
- **NIST FIPS 203 — ML-KEM:** https://csrc.nist.gov/pubs/fips/203/final  
  Defines ML-KEM as a KEM for establishing a shared secret over a public channel. It is not needed in an interactive one-time invoice where the payer already receives the exact one-time key-hash payment instruction and there is no encrypted discovery note to deliver.
- **NIST SP 800-227 — Recommendations for Key-Encapsulation Mechanisms:** https://csrc.nist.gov/pubs/sp/800/227/final  
  Relevant if a future static/non-interactive payment code adopts ML-KEM. Review its recommendations rather than composing KEM + KDF + AEAD ad hoc.
- **RFC 9936 — Use of ML-KEM in CMS:** https://www.rfc-editor.org/rfc/rfc9936.html  
  Emphasizes RNG quality, protection of private/ephemeral keys, side-channel considerations, and not using ML-KEM intermediate values directly. It also recommends using a given ML-KEM key pair in only one scheme.
- **RFC 9958 — Post-Quantum Cryptography for Engineers:** https://www.rfc-editor.org/rfc/rfc9958.html  
  Explains that KEMs do not inherently authenticate parties, provide freshness or prevent replay; protocol context binding and a KDF are needed when KEM is used.
- **ERC-8441 — Hybrid post-quantum stealth address scheme:** https://ercs.ethereum.org/ERCS/erc-8441  
  A useful comparison for PQ announcement/receiver-discovery privacy. Its scheme uses ML-KEM-768 combined with secp256k1 ECDH, but spending remains ECDSA on secp256k1. It is therefore not a drop-in Qaspa construction and does not satisfy Qaspa's PQ-spend requirement.
- **BIP-352 — Silent Payments:** https://bips.dev/352/  
  Demonstrates reusable static payment codes and no-notification scanning, but relies on secp256k1 ECDH and additive elliptic-curve key tweaks. ML-DSA does not provide the same simple public-key tweak operation.
- **BIP-47 — Reusable Payment Codes:** https://bips.dev/47/  
  Useful UX/notification trade-off reference, not a PQ stealth protocol.

### Research conclusion

The v1 key-hash invoice is intentionally less ambitious than BIP-352/ERC-8441: it requires the payer to receive a fresh invoice. In exchange it avoids inventing a post-quantum key-tweak construction and avoids adding a KEM ciphertext to every transaction. This is a design trade-off, not a claim that one-time invoices provide the same UX as a reusable static payment code.

The key-hash output itself is a proposed Qaspa consensus construction and has not been standardized or independently cryptographically reviewed. Its hiding/binding assumptions, domain separation, suite binding, transaction sighash interaction and script execution must be reviewed before implementation is enabled on mainnet.
