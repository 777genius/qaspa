# Этап 0: Scope и Non-Goals

> **Genesis v1 privacy contract:** follow [PQ one-time receive invoice specification](../plans/PQ_STEALTH_RECEIVE_V1.md). This document's original view-tag / ephemeral-secp256k1 stealth sections describe the legacy script version 16 only. They are not the PQ mainnet design.

## Цель документа

Зафиксировать границы проекта Qaspa Explorer, чтобы команда понимала что делаем, а что — нет.

## Scope

### Обязательно (MVP)

1. **Block Explorer**
   - Просмотр блока по hash.
   - Список последних блоков.
   - DAG-визуализация, если доступна в upstream.
   - DAA score, blue score, timestamp, miner, transaction count.

2. **Transaction Explorer**
   - Просмотр транзакции по txid.
   - Inputs/outputs с разрешением previous outpoints.
   - Статус accepted/pending/rejected.
   - Явное отображение output type/version и cryptographic suite.
   - Для PQ one-time outputs показывать публичный 32-byte key hash как opaque commitment; суммы и транзакционные метаданные остаются публичными.

3. **Address / invoice outputs**
   - Баланс и UTXO для поддерживаемых обычных адресов.
   - История транзакций для обычных публичных адресов.
   - Отдельная поддержка dedicated PQ key-hash output.
   - Не показывать владельца, имя, invoice label или историю пользователя по PQ key hash.
   - Не представлять одноразовый invoice как reusable static address.

4. **Legacy stealth (script version 16)**
   - Сохранять отображение legacy view_tag, ephemeral_pubkey и destination_pubkey только для совместимости/тестнета, если legacy output type вообще включён.
   - Явно помечать как legacy secp256k1 ECDH/Schnorr, не post-quantum.
   - Не смешивать с PQ one-time output и не переиспользовать старый parser.

5. **Network info**
   - BlockDAG info, tip hashes, virtual info.
   - Coin supply, network stats, hashrate/difficulty, health.

6. **Realtime**
   - Публичные события new blocks / transactions / virtual chain changes.
   - Не создавать приватные wallet subscriptions по умолчанию.

### Post-MVP

- ML-DSA anchors/delegations, если они остаются частью протокола.
- Mempool и rich analytics.
- Reusable payment-code UX только после отдельного дизайна; не предполагать, что это тот же invoice.

## Non-Goals

1. Wallet functionality: no private keys, signing or connect-wallet.
2. Public stealth ownership tracking: explorer cannot infer an owner or expose a wallet's invoice list.
3. Token/NFT explorer.
4. Mining pool dashboard.
5. Mobile app.

## Privacy and API rules

- Explorer never requests ML-DSA private keys, KEM decapsulation keys or wallet backups.
- Public API may display a key hash and public output data, but must not claim that it identifies a person.
- A lookup by invoice hash can reveal to the API operator which invoice the caller is interested in. Wallets seeking stronger privacy should query their own node or download/scan public data locally.
- The old `/stealth/scan?view_tag=...` route belongs only to legacy ECDH stealth. It is not required for PQ one-time invoices and must not accept private scan material.
- Indexer stores public output type/version, suite, key hash, amount, outpoint, block and spent/reorg state only. Never store wallet ownership or decrypted invoice data.

## Performance

Existing targets (<100ms transaction, <50ms block, <50ms address balance, <200ms address history, 1000 RPS) remain provisional service targets, not measured production guarantees. Add benchmarks for PQ key-hash lookup and reorg indexing.

## Data and compatibility

- Index only accepted transactions in the canonical accepted state and handle DAG reorgs deterministically.
- Store script version/output type as first-class fields.
- Unknown output versions must be handled as opaque/unsupported according to a documented rule; never parse them as legacy stealth.
- REST response changes must be versioned/additive and contract-tested.

## Checklist

- [ ] PQ output type and suite contract matches Rust consensus.
- [ ] Legacy v16 is explicitly segregated from PQ outputs.
- [ ] Public API does not expose private wallet state.
- [ ] Explorer copy correctly states transparent amounts and public graph.
- [ ] Reorg and indexer E2E pass on a Qaspa network.
