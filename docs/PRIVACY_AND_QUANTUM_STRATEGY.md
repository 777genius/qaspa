# Privacy & Quantum Resistance Strategy

> **Status (2026-12-04):** The earlier ECC/Schnorr “Master & Commander” and ECDH stealth descriptions are historical, not a valid post-quantum mainnet design.

## Canonical Genesis v1 proposal

The current proposal for owner review is **post-quantum one-time receive invoices with receiver unlinkability and transparent amounts**.

Normative design proposal:
- [PQ one-time receive invoice protocol — Genesis v1](plans/PQ_STEALTH_RECEIVE_V1.md)

The preferred compact implementation uses:
- a fresh ML-DSA-44 keypair per invoice;
- a 32-byte BLAKE2b-256 hash of the canonical ML-DSA public key;
- a new address type, tentatively `PubKeyMLDSAHash` (proposed address version byte 3);
- existing ScriptPublicKey version 0 and a 37-byte script:
  `OP_DUP OP_BLAKE2B OP_DATA32 <key_hash> OP_EQUALVERIFY OP_CHECKSIGMLDSA_QASPA_V1` (candidate context-bound opcode);
- ML-DSA-only spending, with no Schnorr/ECDSA fallback for these outputs;
- transparent amounts.

The current script engine contains the hash/stack primitives and a legacy ML-DSA-44 verifier, but that verifier uses an empty FIPS 204 context and generic sighash. Genesis requires a new context-aware, chain-bound ML-DSA opcode (candidate name `OP_CHECKSIGMLDSA_QASPA_V1`). The resulting 37-byte template could fit the 150-byte coinbase miner-script limit, but it is not yet implemented or proven by E2E.

## What the privacy claim means

Fresh one-time key hashes hide the recipient's persistent identity from chain-only observers, provided invoices are privately delivered and never reused. The payer knows the invoice. Amounts, sender inputs, graph, timing, block inclusion and network metadata remain public. When the output is spent, the public key is revealed and the spend is linked to that UTXO.

Do not describe v1 as full anonymity, confidential transactions, untraceable payments or network privacy.

## ML-DSA master/delegation correction

A cold ML-DSA master that delegates spending to Schnorr/Ed25519 keys does not make those delegated spends post-quantum. A future quantum attacker can break the ECC spending key. Every spend of funds marketed as PQ-protected must be authorized by ML-DSA under consensus.

## Legacy stealth

Existing `crypto/stealth` and wallet stealth account use secp256k1 ECDH, view tags, public-key tweaks and Schnorr spending. Keep them separate for legacy/testnet compatibility if needed. Do not enable them as PQ-safe on Qaspa mainnet.

## Why no ML-KEM in Genesis v1

The chosen UX is an interactive one-time invoice. The recipient gives the payer the exact invoice; the wallet recognizes the output by its key hash. There is no encrypted discovery note to deliver, so ML-KEM adds complexity without improving this threat model.

ML-KEM is relevant to a future non-interactive reusable payment code. That needs a separate design and key-anonymity analysis.

## Future privacy roadmap

- Batch/pre-generated invoices and reusable payment convenience can be added at wallet/application/pool level while reusing the same v1 output.
- A fully non-interactive KEM-based static payment code may introduce new on-chain payload/semantics; assume a consensus upgrade/hard fork unless compatibility is proven.
- Confidential amounts and sender anonymity require commitments/proofs and consensus changes. Assume a hard fork and migration plan.
- Network-layer privacy is a separate node/network concern.

No future privacy upgrade should be promised as a wallet-only update until compatibility with the exact old consensus rules has been demonstrated.


## Mempool/fee qualification caveat

The proposed 37-byte output is not yet spendable through current standard relay policy: its ML-DSA signature script is about 3,739 bytes, while the current mempool standard signature-script cap is 2,500 bytes. The protocol proposal therefore includes a required 4,000-byte standard scriptSig cap, new output classification, PQ-aware dust/unsigned-fee estimation and multi-input transient-mass tests. Until those changes are implemented, do not claim the compact output is wallet-usable or relayable.


## Independent chain identity is a separate Genesis blocker

The current source still uses Kaspa `MAINNET_PARAMS`, the Kaspa mainnet `GENESIS`, Kaspa DNS seeders and maps the `qaspa` address prefix alias to the same `Prefix::Mainnet` enum as `kaspa`. A different HRP alone does not create an independent network or protect against transaction replay. Genesis launch planning must include a unique Qaspa network identity, genesis, P2P/RPC configuration, address prefix and transaction-signature chain domain. See the detailed decision in [PQ one-time receive invoice protocol](plans/PQ_STEALTH_RECEIVE_V1.md).


## Genesis lineage and strict-PQ compatibility

The current source's Genesis constant is inherited from Kaspa mainnet. If Qaspa imports an existing chain snapshot, the inherited UTXO state may contain classical Schnorr/ECDSA outputs; a strict PQ-only policy then needs a reviewed transition rule. A new independent Genesis avoids inheriting those outputs but requires a fresh supply/emission plan. This is a separate owner decision, not solved by changing the address HRP.


## Wallet transaction-signing gap

The inspected wallet has ML-DSA key generation and master/delegation message signing, but its normal transaction signer still uses secp256k1 keys and `sign_with_multiple_v2`. A dedicated ML-DSA UTXO transaction signer and wallet dispatch/storage integration are required before direct ML-DSA or key-hash invoice outputs can be spent through the normal wallet.
