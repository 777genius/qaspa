# Qaspa — полный план синхронизации с актуальным Rusty Kaspa

> **Статус:** план реализации, не утверждение о выполненной синхронизации или production readiness.
> **Цель:** полностью обновить техническую основу Qaspa относительно актуального `kaspanet/rusty-kaspa`, сохранив необходимые изменения обеих сторон и не изменив случайно Qaspa consensus, economics, PQ policy, privacy или network identity.
> **Scope:** один репозиторий `qaspa-org/qaspa`; отдельная интеграционная ветка; один основной implementation PR после принятия плана.
> **Правило:** синхронизировать полезную техническую основу полностью; новые правила и функции сети Kaspa включать только после отдельного обоснования и проверки совместимости с Qaspa.

## 1. Executive decision

Рекомендуется **полная техническая синхронизация**, а не ограниченный cherry-pick нескольких очевидных исправлений и не переписывание Qaspa с нуля.

Полная синхронизация означает:

- обновить общую Rust/Kaspa основу, зависимости, инструменты и исправления;
- перенести актуальные security и correctness fixes;
- согласовать P2P, consensus, UTXO, mempool, transaction mass, serialization, storage, IBD, RPC, wallet и mining;
- сохранить и адаптировать уникальные изменения Qaspa;
- сохранить исходную историю и авторство обеих сторон;
- подтвердить результат тестами, сравнением старой и новой реализаций и независимым ревью.

Она **не означает**:
- автоматически принять Kaspa genesis, network defaults, emission, reward rules или activation heights;
- автоматически включить все новые covenant/opcode/consensus features;
- заменить PQ-путь обычным Schnorr;
- объявить существующий stealth spend PQ-safe без доказательств;
- переписать несвязанные компоненты или внедрять экспериментальные подсистемы без измеримой пользы.

Qaspa остаётся самостоятельной сетью и продуктом.

## 2. Baseline, история и исходное состояние

### 2.1. Ранее проверенная точка сравнения

Предыдущий аудит зафиксировал:

| Объект | SHA |
|---|---|
| Qaspa master до восстановления сервисов | `e671e73775ea1a82fd066b29a162589edf77770a` |
| Rusty Kaspa upstream на момент аудита | `68cf8a51ff7c39a82b85d85c85eb818a51c2b6d1` |
| Общий предок | `3be6630fea6eccc87c906b632f3cd1ec2152907a` |
| Последний upstream merge в старом Qaspa baseline | `3306e991e83f1d175dbe660cc962546648321569` |

В этой точке upstream имел 172 коммита после общего предка. Доступный GitHub Compare показывал до 300 файлов; оценка около 11,205 добавленных и 1,181 удалённой строки Rust/Proto относится только к возвращённой выборке. Она не является полной LOC-оценкой репозитория или трудозатрат.

### 2.2. Текущая точка Qaspa

Во время подготовки этого плана Qaspa master уже продвинулся до:

- `d32b0316c63b20b87f9bd3341f498c777317cc72`

В частности, ранее открытый PR #17 по восстановлению сервисов был интегрирован в master. Это изменение обязательно учитывать: services, explorer/API/indexer/socket/pool/faucet и связанные файлы не должны потеряться в sync.

PR #16 — отдельный открытый технический аудит MVP/PQ/mining/network identity. Его выводы нужно учитывать как входные evidence, но не смешивать документационный PR с implementation PR.

### 2.3. Обязательное обновление baseline перед реализацией

В начале реализации повторно получить:
- текущий Qaspa master SHA;
- текущий upstream master SHA;
- актуальные tags/release branches;
- открытые PR и их HEAD/base;
- все ветки Qaspa и последние sync branches;
- полный commit graph и merge bases;
- полный локальный diff обеих сторон.

Не использовать указанные выше SHA как неизменные цели. Это исторические anchors для воспроизводимости предыдущего аудита.

### 2.4. Recovery и сохранность

До любых интеграционных изменений:

1. Получить полный clone Qaspa и upstream.
2. Получить все remote refs/tags, включая не-default branches, относящиеся к Qaspa.
3. Зафиксировать baseline SHAs.
4. Сохранить независимый recovery bundle или зеркальный clone.
5. Проверить восстановление bundle в отдельный каталог.
6. Сохранить незакоммиченные изменения, stash и worktree, если они существуют.
7. Сверить список tracked/untracked/ignored файлов, которые относятся к проекту.
8. Сохранить локальные сервисные репозитории и recovery artifacts, относящиеся к PR #17.
9. Не включать секреты, локальные credentials, caches, build outputs и private environment files.
10. Не переписывать авторство upstream-коммитов и не обходить hooks.

**Gate 0:** обе исходные линии можно восстановить независимо; ни один существующий PR/branch не потерян; зафиксированы baseline build/test results.

## 3. Неизменяемые инварианты Qaspa

Эти инварианты определяют, как разрешать конфликты и оценивать upstream изменения.

### 3.1. Network identity и genesis

Сохранить и отдельно квалифицировать:
- уникальный Qaspa genesis block и hash;
- уникальный NetworkId / NetworkType;
- Qaspa address prefix;
- DNS seeders и peer defaults;
- network-specific RPC defaults;
- activation schedule;
- genesis timestamp/parameters;
- chain identity в wallet, CLI, explorer, bridge и SDK.

PR #16 отметил риск наследования Kaspa genesis/DNS seeders/network type/address prefix в текущих параметрах. Проверить эти места по свежему коду и устранить до mainnet freeze. Нельзя считать, что fork автоматически получил независимую сетевую идентичность.

### 3.2. Economics и consensus policy

Сохранить Qaspa-specific:
- emission schedule;
- subsidy/reward calculation;
- coinbase construction;
- reward maturity;
- fee policy, если она является consensus-sensitive;
- DAA/blockrate/GHOSTDAG parameters;
- PoW choice and parameters;
- activation points;
- block/transaction limits;
- consensus-visible script policy.

Любое изменение этих параметров должно иметь отдельное обоснование и тестовые vectors. Upstream default не является автоматически корректным значением Qaspa.

### 3.3. PQ spending

Для каждого UTXO, который Qaspa называет PQ-protected:
- consensus spend validation обязана требовать согласованную ML-DSA-проверку;
- отсутствующая/невалидная подпись отклоняется;
- неверный parameter set отклоняется;
- fallback на Schnorr/ECDSA запрещён;
- кошелёк не является единственной точкой enforcement;
- одинаковые данные дают одинаковый результат на всех узлах.

Нужно различать ML-DSA primitive, wallet integration, output construction и consensus enforcement. Наличие crate или master account само по себе не доказывает PQ-защиту всех средств.

### 3.4. Privacy

Сохранить и проверить:
- stealth key derivation;
- ECDH;
- one-time outputs;
- view tags;
- wallet scanning;
- spending;
- recovery/import;
- защиту секретов и приватных метаданных.

Текущий аудит PR #16 выявил, что stealth spend path использует secp256k1/Schnorr. Такой spend нельзя представлять как PQ-safe. До появления независимо проверенной PQ-safe схемы он должен быть отключён/ограничен для средств, подпадающих под обязательную PQ policy. Сохранить исходные разработки и историю, не теряя возможность дальнейшего развития.

Stealth receiver unlinkability не равна полной анонимности: sender, amount, transaction graph, timing и network metadata могут оставаться видимыми. Не завышать privacy claims.

### 3.5. Mining

Сохранить утверждённый PoW (в текущем плане предполагается kHeavyHash), Qaspa coinbase/payout semantics и цель совместимости с существующими ASIC/Stratum clients. Но:
- проверить bridge и node integration;
- проверить реальные shares/jobs/blocks;
- проверить размер miner payout script с PQ форматом;
- не считать dev miner agent production miner;
- не считать Stratum Bridge полноценным pool payout accounting;
- явно учитывать ранний low-hashrate / 51% attack risk.

Смена PoW или переход к merge-mining — отдельное архитектурное решение, не часть автоматического upstream sync.

### 3.6. Serialization, state и compatibility

Не допустить незаметного изменения:
- transaction IDs;
- block/header hashes;
- wire message interpretation;
- script version semantics;
- UTXO state;
- database encoding/schema;
- wallet backup formats;
- RPC/gRPC/wRPC contracts;
- fee/mass calculation.

Любой breaking change требует явной Qaspa migration/activation policy.

## 4. Полный аудит обеих линий

### 4.1. Upstream inventory

Получить полный список всех upstream commits после общего предка, включая:
- merge commits и их ancestry;
- file additions/deletions/renames;
- новые crates и зависимости;
- изменения публичных API;
- consensus changes;
- security/correctness fixes;
- tests/fixtures/benchmarks;
- workflows/build scripts;
- docs и release notes.

Не полагаться на GitHub Compare response, если он ограничивает число файлов. Использовать локальный Git graph/diff, а GitHub API — для cross-check и ссылок.

### 4.2. Qaspa inventory

Получить полный список всех Qaspa-only commits и изменений после общего предка, включая:
- ML-DSA;
- FFI;
- stealth;
- transaction/script extensions;
- wallet and CLI;
- consensus/network params;
- transaction mass;
- mining/bridge;
- testnet/miner/controller;
- restored services из PR #17;
- explorer/API/indexer/socket/pool/faucet;
- workflows/build;
- docs and tests.

Не ограничивать аудит известными crypto crates. Любое уникальное изменение Qaspa может находиться в обычном upstream файле.

### 4.3. File overlap

Предыдущая выборка выявила 36 общих изменённых путей. Это не означает 36 текстовых merge conflicts, но все пересечения требуют семантического review.

Особенно чувствительны:
- `consensus/core/src/mass/mod.rs`;
- `consensus/core/src/config/params.rs`;
- `consensus/core/src/sign.rs`;
- `consensus/client/src/transaction.rs`;
- `consensus/client/src/utxo.rs`;
- `crypto/addresses/src/*`;
- `crypto/txscript/src/*`;
- Cargo workspace/lockfile;
- bridge/mining/network configuration.

Проверить и изменения, не пересекающиеся по путям: upstream может добавлять новую обязательную защиту в новом файле или crate.

### 4.4. Классификация каждого изменения

Каждый upstream commit/file и каждый Qaspa-only change получает одну метку:

- **PORT** — переносить без существенной адаптации;
- **ADAPT** — переносить с изменениями для Qaspa;
- **KEEP-QASPA** — оставить Qaspa реализацию;
- **REPLACE-WITH-UPSTREAM** — upstream уже имеет эквивалентную/лучшую реализацию, но требуется доказать сохранность поведения;
- **SKIP-MVP** — отложить, с объяснением причины;
- **REVIEW-REQUIRED** — пока недостаточно evidence.

Запись должна содержать: SHA/path, назначение, затронутые подсистемы, consensus impact, PQ/privacy impact, data/API impact, решение, evidence/tests и статус.

Security/correctness fix нельзя пометить SKIP только потому, что его сложно переносить. Нужна конкретная причина и оценка риска.

## 5. Стратегия интеграции

### 5.1. Интеграционная ветка

Создать отдельную ветку от свежего Qaspa master. Master не менять до завершения gates.

Рекомендуемый подход — сохранить upstream ancestry и объединить линии контролируемо, а не делать 172 независимых cherry-pick без необходимости. Но сам merge не является завершением синхронизации.

Если чистый merge слишком широко смешивает несовместимые consensus изменения, разрешается staged integration по логическим подсистемам с сохранением исходных refs и документированным ancestry. Нельзя переписывать upstream authorship.

### 5.2. Порядок интеграции

1. Baseline, recovery, branch/PR inventory.
2. Full upstream/Qaspa diff classification.
3. Cargo workspace, dependencies, toolchain.
4. Common utilities/build/logging.
5. P2P and connection lifecycle.
6. Consensus core / DAG / DAA / pruning.
7. Transaction core / scripts / signatures.
8. UTXO / mempool / coinbase / mining manager.
9. Transaction mass / fee / serialization.
10. IBD / storage / database.
11. RPC / protocol / SDK.
12. Wallet / ML-DSA / stealth integration.
13. Stratum bridge / ASIC qualification.
14. Restored Qaspa services and end-to-end integration.
15. Final differential tests, independent review, merge readiness.

Независимые направления можно вести параллельно, но файлы с общим владельцем и consensus-sensitive решениями должны интегрироваться последовательно.

### 5.3. Конфликты

Для каждого конфликтного участка:
1. Сохранить upstream и Qaspa варианты.
2. Установить intent обеих сторон.
3. Определить consensus/data/security impact.
4. Выбрать минимальное решение, сохраняющее необходимые свойства.
5. Добавить/обновить тест, который отличает корректное поведение от регрессии.
6. Зафиксировать краткое решение с ссылками на исходные commits.

Отсутствие текстового конфликта не доказывает отсутствие semantic conflict. И наоборот, текстовый конфликт не означает необходимость большого рефакторинга.

## 6. Подробный scope по подсистемам

### 6.1. Cargo workspace, dependencies, toolchain — P0/P1

Проверить:
- workspace members и features;
- Rust edition/MSRV;
- Cargo.lock;
- build scripts;
- native/WASM/FFI targets;
- RocksDB and native dependencies;
- crypto crates;
- RNG;
- unsafe dependencies;
- transitive advisories;
- reproducible build inputs.

Переносить необходимые security fixes и совместимые версии. Не обновлять unrelated dependencies без причины. Не удалять Qaspa crates из workspace. Проверить, что ML-DSA и stealth dependencies не заменены несовместимыми upstream версиями.

**Gate:** все заявленные MVP targets собираются; lockfile разрешён; Qaspa crates присутствуют; dependency changes объяснены.

### 6.2. P2P, connection manager, address manager — P0

Согласовать:
- message framing;
- maximum message size;
- decompression limits;
- parent/count limits;
- connection quotas;
- peer lifecycle;
- timeouts/backpressure;
- malformed messages;
- peer reject/ban;
- reconnect;
- duplicate/replay behavior;
- memory/CPU bounds;
- shutdown/resource cleanup;
- metrics cardinality.

Проверить upstream ограничения, включая изменения максимального размера P2P messages. Не копировать лимиты механически: они должны быть согласованы с максимальными Qaspa blocks, transactions, scripts и PQ signatures. Но не оставлять старые чрезмерные лимиты без доказательства необходимости.

Tests: oversized frame, decompression bomb, malformed payload, invalid parent count, connection churn, peer ban/reconnect, resource exhaustion, shutdown and leak tests.

**Gate:** внешние входы ограничены, malformed inputs отклоняются, допустимый Qaspa traffic проходит.

### 6.3. BlockDAG, GHOSTDAG, DAA, consensus pipeline — P0

Проверить:
- header/block validation;
- GHOSTDAG ordering;
- merge set;
- reachability;
- virtual state;
- DAA score and difficulty;
- timestamp rules;
- block acceptance/rejection;
- coinbase/subsidy;
- pruning point and proof;
- consensus state transitions;
- historical compatibility.

Для каждого изменения определить, меняет ли оно consensus result или только внутреннюю производительность/API. Любое влияние на block validity, ordering, DAA, reward, UTXO или activation — direct consensus change и требует Qaspa-specific decision.

Не включать Kaspa activation heights, genesis, network params и covenant rules автоматически.

Tests:
- deterministic vectors;
- same input DAG -> same ordering/state;
- invalid block rejection;
- fork/reorg cases;
- DAA boundary cases;
- historical activation boundaries;
- independent node state equality;
- restart/recovery consistency.

**Gate:** нет необъяснённого расхождения consensus между старой reference версией (для неизменённых правил) и интегрированной Qaspa.

### 6.4. Transaction core, scripts, signatures — P0

Согласовать:
- transaction/input/output model;
- script public key versions;
- script engine;
- sighash and signature hash;
- transaction IDs;
- serialization/field ordering;
- signature verification;
- coinbase rules;
- max counts and lengths;
- script resource limits.

ML-DSA должен оставаться отдельным явно определённым PQ path с consensus enforcement. Не менять стандартный Schnorr path так, чтобы PQ checks обходились или применялись к неверным script types.

Проверить текущие ограничения на coinbase miner script и размер ML-DSA key/script. Не решать это простым увеличением лимита без анализа wire format, transaction/block mass, block propagation и DoS bounds. Выбрать и протестировать конкретный payout design до genesis freeze.

Tests: FIPS vectors, wrong-level key/signature, invalid signature, missing signature, malformed scripts, oversized payload, sighash vectors, transaction ID stability, coinbase admission and script version compatibility.

### 6.5. Transaction mass, storage mass, fees — P0

Сравнить upstream и Qaspa формулы:
- tx bytes;
- script public key bytes;
- sigops;
- storage mass;
- PQ public key/signature overhead;
- stealth output overhead;
- maximum transaction/block mass;
- wallet fee estimation.

Не допустить double counting или undercounting PQ payload. Wallet estimate и consensus acceptance должны использовать согласованные правила.

Создать небольшой golden corpus: обычная tx, PQ tx, multi-input, maximum-size, invalid and boundary transactions; для каждой зафиксировать mass, fee и expected acceptance.

**Gate:** нельзя обойти limits через PQ/script payload; wallet не занижает необходимую комиссию; одинаковая tx даёт одинаковый mass.

### 6.6. UTXO, mempool, coinbase, mining manager — P0

Перенести актуальные correctness/security fixes:
- coinbase rejected from mempool;
- duplicate inputs;
- double-spend checks;
- UTXO lookup/spend/create;
- mempool admission/eviction;
- dependency/conflict handling;
- reorg behavior;
- transaction relay;
- template selection;
- fee/mass ordering.

Сохранить Qaspa reward logic и PQ payout. Проверить, что upstream mempool policy не отклоняет легальные Qaspa transactions и не пропускает invalid PQ spends.

Tests: coinbase rejection, double spend, conflicting tx, reorg, mempool restart, invalid PQ signature, reward maturity, block template and payout validation.

### 6.7. Pruning, IBD, sync, storage — P0/P1

Проверить:
- chunked IBD and protocol compatibility;
- download/validation limits;
- pruning proof invariants;
- pruning point handling;
- UTXO reconstruction;
- database schema/version;
- interrupted sync/resume;
- disk exhaustion;
- low-I/O tradeoffs;
- storage migration/recovery.

Переносить необходимые correctness/security improvements. Experimental stores и `lowio` включать только если benchmark подтверждает пользу и memory limits приемлемы. Не создавать новую storage architecture без доказанной необходимости.

Tests: fresh sync from genesis, interrupted sync, restart/resume, pruning proof, UTXO equality, corrupted/incomplete DB recovery and disk pressure.

### 6.8. Protocol versions, RPC, gRPC, wRPC — P1

Проверить:
- P2P protocol versions;
- chunked IBD negotiation;
- RPC/gRPC/wRPC methods and messages;
- subscription behavior;
- serialization;
- error handling;
- network identity in defaults;
- CLI/wallet API consumers.

Protocol v11 и chunked IBD оценить как полезные кандидаты, но включать после проверки, что все Qaspa nodes согласованно поддерживают выбранный набор versions. Не заявлять compatibility без interoperability tests.

### 6.9. Wallet, address, SDK — P0/P1

Сохранить Qaspa wallet crates, key handling, ML-DSA account work, stealth scanning code и CLI integrations.

Переносить полезные upstream improvements:
- UTXO pagination;
- `get_utxos_by_addresses_v2`;
- incremental wallet sync;
- fee calculation;
- address parsing;
- transaction construction;
- recovery and RPC error handling.

Проверить полный flow:
1. Create wallet and backup.
2. Restore wallet.
3. Derive Qaspa PQ address.
4. Receive actual Qaspa mining reward.
5. Wait for maturity.
6. Build PQ transaction.
7. Calculate correct mass/fee.
8. Sign with ML-DSA.
9. Broadcast and confirm.
10. Restart wallet and verify state.

PR #16 указывает, что наличие ML-DSA account не доказывает generic signer, fee/mass estimator и coinbase-to-spend flow. Это должно быть проверено на свежем коде, а не принято как уже исправленное.

### 6.10. Mining / Stratum Bridge — P0

Синхронизировать bridge security and correctness fixes. Проверить:
- Path Traversal;
- CLOSE_WAIT and resource leaks;
- Prometheus cardinality;
- connection limits;
- share validation;
- job lifecycle;
- stale jobs;
- extranonce;
- reconnect;
- difficulty/target;
- payout address parsing;
- coinbase payload/script limits;
- block submission and acceptance.

Не считать testnet miner agent production ASIC client или pool. Для реального qualification проверить hardware/ASIC client -> bridge -> Qaspa node -> accepted block -> coinbase reward -> maturity -> PQ spend. Pool accounting/payout distribution — отдельный компонент, если он входит в launch model.

### 6.11. ML-DSA, stealth, privacy — P0 preservation

ML-DSA:
- parameter set decision;
- key generation/storage/backup;
- signing and verification;
- serialization;
- FFI/WASM/native;
- zeroization;
- error handling;
- consensus script integration;
- no downgrade;
- cross-node deterministic verification.

Stealth:
- ECDH/key derivation;
- one-time output;
- view tags;
- scanning;
- spend;
- restore;
- metadata leakage;
- PQ compatibility.

Не заменять Qaspa crypto implementation механически. Проверить primitive provenance/version, known-answer vectors, malformed inputs and side-channel-sensitive operations. AI code review не заменяет независимую криптографическую экспертизу.

### 6.12. Restored services and auxiliary repositories — P1

Сохранить изменения PR #17:
- explorer;
- API;
- indexer;
- socket;
- pool/faucet components;
- Compose and E2E;
- documentation and source history.

Проверить, что новые RPC/protocol/network types не ломают эти сервисы. Не переписывать сервисы в рамках Rust core sync. Интегрировать только необходимые контрактные изменения и тестировать сервисы по их фактическому scope. Учитывать отдельные лицензии и upstream происхождение восстановленных компонентов.

## 7. Новые upstream функции: политика MVP

| Возможность | Решение |
|---|---|
| P2P hardening and message bounds | Перенести и адаптировать |
| Protocol v11 / chunked IBD | Перенести после compatibility review |
| Pruning invariants | Перенести обязательные correctness changes |
| UTXO pagination / v2 lookup | Перенести, если совместимо с wallet/services |
| `lowio` | Benchmark; включить только при доказанной пользе |
| Toccata/covenants | Разобрать consensus dependencies; не активировать автоматически |
| New covenant opcodes/lookup | SKIP-MVP без прямой необходимости |
| no_std consensus components | SKIP-MVP, если не требуется target |
| Experimental SMT stores | REVIEW; не внедрять только из-за новизны |
| Wallet/fee improvements | Перенести после PQ-aware tests |
| New APIs/CLI helpers | Перенести только полезные и совместимые |

Полная техническая синхронизация означает, что новые upstream commits не остаются без оценки. SKIP-MVP — это осознанное решение, а не пропущенное изменение.

## 8. Dependency и API compatibility policy

Для каждого dependency/API change:
- определить минимальную необходимую версию;
- проверить MSRV и target compatibility;
- проверить license/advisory/unsafe surface;
- проверить downstream crates;
- обновить lockfile;
- зафиксировать breaking changes;
- добавить tests для affected consumers.

Не проводить unrelated dependency refresh или массовый rename ради чистоты diff. Сохранять public API там, где нет веской причины менять его. Если upstream API существенно изменился, адаптировать Qaspa consumers в рамках одного согласованного изменения.

## 9. Сравнительная и adversarial тестовая программа

### 9.1. Baseline

До изменений запустить:
- cargo check/build на поддерживаемых targets;
- тесты затрагиваемых crates;
- PQ/stealth tests;
- consensus/UTXO/mempool tests;
- wallet tests;
- bridge tests;
- devnet/network tests;
- service tests для PR #17.

Сохранить команды, toolchain, logs, test counts и failures. Baseline failure не приписывать синхронизации.

### 9.2. Targeted tests

После каждого логического блока запускать его тесты. Это локализует ошибки и позволяет параллельно работать над независимыми подсистемами. Не ждать полного CI для несвязанных задач, но не объявлять подсистему готовой без targeted evidence.

### 9.3. Differential tests

Использовать старый Qaspa как reference для сценариев, где поведение должно остаться прежним:
- genesis identity;
- DAG ordering;
- DAA/difficulty;
- block acceptance;
- transaction IDs;
- script validation;
- UTXO state;
- coinbase/rewards;
- transaction mass/fees;
- wallet receive/spend;
- stealth scanning/spending (только если сценарий поддержан и безопасен).

Если upstream fix намеренно меняет результат, зафиксировать ожидаемое отличие и причину. Не принимать unexplained divergence.

### 9.4. Multi-node E2E

Несколько независимых узлов и независимые datadirs:
1. Start fresh Qaspa network.
2. Verify unique Qaspa genesis/network identity.
3. Connect peers.
4. Mine and propagate blocks.
5. Submit normal and PQ transactions.
6. Verify consensus and UTXO state on every node.
7. Test disconnect/reconnect.
8. Restart a node and resume sync.
9. Test malformed/oversized peer messages.
10. Mine Qaspa reward.
11. Wait for maturity.
12. Spend with ML-DSA.
13. Restore wallet and verify the same funds/state.
14. Compare final consensus/UTXO snapshots.

Process-alive/RPC-smoke scripts не являются monetary E2E. Исторические sample outputs и docs не являются evidence текущего PASS.

### 9.5. Fuzz/resource/security tests

Проверить входные границы:
- P2P frames and decompression;
- transaction/script/signature parsing;
- oversized PQ payloads;
- integer overflow/underflow;
- mempool conflicts/floods;
- peer churn;
- storage interruption/recovery;
- serialization round-trip and malformed fields.

Использовать существующие harnesses; добавлять только недостающие fuzz targets. Не создавать новую test framework без необходимости.

### 9.6. Performance benchmarks

Измерить до/после:
- P2P propagation p50/p95;
- IBD throughput and peak memory;
- block validation CPU;
- ML-DSA verify throughput;
- transaction mass/fees;
- mempool memory;
- storage write/read and recovery;
- bridge share/job throughput.

Включить PQ transaction workloads и realistic block sizes. Не обещать TPS/latency без измерений.

## 10. Десять кругов ревизии

Каждый круг — отдельная проверка плана и текущего diff. Найденные замечания исправляются или получают чёткое обоснование; формальное перечитывание не засчитывается.

1. **Scope/architecture:** нет ли ненужного переписывания, смешения независимых продуктов и over-engineering.
2. **History/completeness:** учтены ли все upstream/Qaspa commits, deletions, renames, branches, restored services.
3. **Consensus:** не изменились ли genesis, DAA, GHOSTDAG, reward, block validity, activation или UTXO semantics.
4. **Security:** не потеряны ли upstream security fixes; нет ли новых DoS/resource issues.
5. **PQ:** каждый protected spend требует ML-DSA; нет downgrade/fallback; проверены coinbase and script size.
6. **Privacy:** stealth and wallet scanning сохранены; ограничения и metadata leakage честно обозначены.
7. **Mining/economics:** PoW, ASIC, Stratum, rewards, difficulty и 51% risk согласованы.
8. **Data/API:** serialization, IDs, database, RPC, protocol versions, wallet backups совместимы.
9. **Testing/evidence:** каждый критический claim подтверждён реальным тестом/log/benchmark; smoke не выдаётся за E2E.
10. **Adversarial simplicity review:** попытаться найти путь потери средств, consensus split, PQ bypass, потерю Qaspa-only изменений или ненужную сложность; удалить лишнее.

Для каждого круга сохранить короткий checklist: findings, fixes, unresolved decisions, reviewer. Consensus/PQ conclusions должны быть независимо перепроверены агентом, который не выполнял соответствующий перенос. ИИ-ревью не заменяет независимую криптографическую экспертизу.

## 11. Порядок параллельной работы ИИ-агентов

Параллелить анализ и независимые подсистемы, а не совместное редактирование одних файлов.

Роли:
- **Coordinator/integrator:** baseline, integration branch, conflict ownership, final decisions.
- **Upstream auditor:** complete commit/file inventory and classification.
- **Consensus auditor:** DAG, DAA, UTXO, pruning, coinbase.
- **Security auditor:** P2P, arithmetic, serialization, resource limits.
- **PQ auditor:** ML-DSA, signature enforcement, downgrade paths.
- **Privacy auditor:** stealth, scanning, wallet and metadata.
- **Mining auditor:** PoW, bridge, Stratum, ASIC.
- **Integration/E2E auditor:** builds, multi-node, services, regression evidence.
- **Independent reviewer:** adversarial final review.

Правила:
- Один владелец integration branch.
- Для каждого критического файла определить одного implementer.
- Другие агенты дают review/findings, не пушат параллельно в тот же участок.
- Consensus-sensitive решения согласовываются до интеграции.
- Не назначать reviewers автоматически.
- Не считать queued/skipped CI PASS.
- Не повторять уже успешные тесты без причины.
- Ожидание CI не блокирует независимые задачи.

## 12. Этапы и acceptance gates

| Этап | Deliverable | Acceptance gate |
|---|---|---|
| 0. Baseline/recovery | refs, bundle, build/test baseline | восстановление проверено |
| 1. Full inventory | complete commits/files matrix | нет необъяснённых изменений |
| 2. Workspace/deps | обновлённая база | supported targets build |
| 3. P2P/security | network hardening | malformed/resource tests PASS |
| 4. DAG/consensus | согласованный consensus | differential vectors PASS |
| 5. Tx/scripts/UTXO/mempool | денежный путь | PQ/coinbase/double-spend PASS |
| 6. Mass/fees/serialization | единые правила | golden vectors PASS |
| 7. IBD/pruning/storage | sync/recovery | fresh sync/restart/state equality PASS |
| 8. Mining/bridge | mining integration | accepted block/reward E2E PASS |
| 9. Wallet/RPC/services | рабочие consumers | PQ receive/send/restore E2E PASS |
| 10. Final qualification | полный evidence report | CI + independent APPROVED |

Независимые этапы можно выполнять параллельно. Нельзя обходить acceptance gate для включения спорной consensus policy.

## 13. Definition of Done

Синхронизация готова к merge только когда:

- [ ] Исходные refs и recovery проверены.
- [ ] Все upstream commits/files классифицированы.
- [ ] Все Qaspa-only changes учтены.
- [ ] PR #17 services сохранены и проверены.
- [ ] Нет необъяснённых deletions/renames.
- [ ] Dependency graph и supported builds проходят.
- [ ] P2P/security/resource tests PASS.
- [ ] Consensus differential tests не имеют необъяснённых расхождений.
- [ ] Genesis/network identity Qaspa подтверждены.
- [ ] Coinbase, rewards, UTXO, mempool и maturity корректны.
- [ ] PQ-protected spends не имеют Schnorr fallback.
- [ ] ML-DSA parameter set и payout/script-size design решены.
- [ ] Stealth ограничения честно обозначены; unsafe path не включён в PQ spend.
- [ ] Transaction mass/fees корректны для PQ.
- [ ] Serialization, IDs, storage, RPC и wallet formats проверены.
- [ ] Fresh IBD, interruption, restart, pruning/recovery PASS.
- [ ] Mining bridge -> accepted block -> reward -> maturity -> PQ spend E2E PASS.
- [ ] Wallet create/backup/restore/receive/send E2E PASS.
- [ ] Service integration tests PASS.
- [ ] Обязательные CI checks PASS; queued/skipped не считаются PASS.
- [ ] Десять ревизий выполнены; критические findings закрыты.
- [ ] Независимое ревью APPROVED.
- [ ] Документация соответствует реальному состоянию.
- [ ] После merge проверены main HEAD и post-merge checks.

Этот DoD не равен автоматическому разрешению mainnet. Перед запуском отдельно квалифицировать hashpower/51% risk, genesis/network freeze, независимую криптографическую проверку и воспроизводимый release.

## 14. Границы scope и явные non-goals

Входит:
- полная техническая синхронизация upstream;
- security/correctness fixes;
- сохранение Qaspa-only changes;
- Qaspa consensus/network/economics;
- ML-DSA enforcement;
- сохранение stealth implementation и безопасных ограничений;
- mining/Stratum integration;
- wallet/RPC/IBD/storage;
- restored services integration;
- regression/E2E and documentation.

Не входит без отдельного решения:
- полная sender anonymity;
- confidential amounts;
- Curve Trees или новая proof system;
- смена PoW;
- автоматическая активация всех covenant/Toccata features;
- переписывание wallet/explorer/pool с нуля;
- экспериментальная storage architecture без benchmark;
- массовый рефакторинг несвязанных crates;
- изменение emission/genesis ради простоты merge.

Если аудит докажет, что дополнительная задача обязательна для безопасности MVP, её можно добавить с точным обоснованием, влиянием и owner decision. Нельзя незаметно расширять scope.

## 15. Открытые решения, которые нужно подготовить владельцу

Не блокируют независимый аудит и техническую работу, но должны быть решены до соответствующего protocol freeze:

1. ML-DSA parameter set и финальный PQ spend/output format.
2. Qaspa unique genesis/network identity and activation policy.
3. Coinbase payout script design при ограничениях размеров.
4. MVP policy для stealth spend: отключить до PQ-safe дизайна или отдельно утвердить безопасную схему.
5. Сохранение kHeavyHash с явным hashpower risk либо отдельное PoW/merge-mining решение.

Для каждого подготовить 2–3 реалистичных варианта, trade-offs, code impact, test evidence и recommendation. Не просить владельца принять абстрактное решение без анализа.

## 16. PR и delivery process

- Этот документ — отдельный documentation Draft PR.
- Implementation — отдельная интеграционная ветка после review плана.
- Один основной implementation PR в пределах репозитория.
- Промежуточные коммиты группировать по логическим подсистемам.
- Пушить завершённые изменения; не копить огромный локальный diff.
- Не назначать reviewers автоматически.
- Не обходить branch protection.
- Получить независимый APPROVED до merge.
- Не считать очереди CI/runner/deploy блокировкой; продолжать независимую работу.
- После merge проверить фактический master SHA, required checks и состояние сервисов.

## 17. Оценка

Ориентир 2–4 недели при активном использовании ИИ — предварительная гипотеза, а не обещание и не доказательство готовности. Срок уточняется после полного local diff inventory и первых compatibility spikes по consensus, PQ, coinbase и transaction mass.

Нельзя оценивать трудозатраты суммой LOC: часть upstream заменяет существующий код, часть — tests/config/docs, часть требует глубокой семантической адаптации.

Главные факторы неопределённости:
- Qaspa network identity/genesis;
- PQ coinbase/output format;
- stealth spend incompatibility;
- transaction mass/fees;
- upstream consensus/storage changes;
- restored services and historical local sources;
- ASIC/bridge qualification.

## 18. Финальное правило

**Синхронизировать техническую основу полностью; сохранять и проверять Qaspa-специфичные правила; новые сетевые функции включать только осознанно.**

Успех измеряется не количеством перенесённых строк, а отсутствием потери изменений обеих сторон, отсутствием необъяснённого consensus drift, обязательной PQ-проверкой защищённых расходов и практичным MVP без лишней сложности.


## 19. Результаты десяти предварительных ревизий этого плана

Эти ревизии относятся к документу и его scope, а не к ещё не выполненной реализации. При реализации все десять проверок повторяются на фактическом diff и evidence.

| Круг | Что критически перепроверено | Исправление/уточнение в плане |
|---|---|---|
| 1. Scope and architecture | Не превращается ли синхронизация в переписывание Qaspa или создание второй архитектуры | Зафиксированы одна integration branch, один основной implementation PR, reuse upstream и явные non-goals |
| 2. History and completeness | Не потеряются ли Qaspa-only changes, ветки, удалённые файлы и восстановленные сервисы | Добавлены полный Git inventory, recovery bundle, PR #17 services и проверка deletions/renames |
| 3. Consensus | Не наследуются ли случайно Kaspa genesis, NetworkId, activation, subsidy или covenant rules | Вынесены отдельные Qaspa network/economics invariants и consensus gate |
| 4. PQ security | Может ли ML-DSA быть обойдён обычной подписью; доказана ли защита coinbase payout | Запрещён fallback; отдельно вынесены coinbase/script size design и end-to-end reward-to-spend |
| 5. Privacy | Не называем ли Schnorr-based stealth spend постквантовым и не обещаем ли полную анонимность | Уточнены реальные privacy guarantees и временное ограничение небезопасного spend path |
| 6. Network security | Не создадут ли слишком большие или слишком малые лимиты DoS либо отказ легитимным PQ transactions | Лимиты должны согласовываться с Qaspa block/tx/script constraints и покрываться resource tests |
| 7. Data/API compatibility | Не сломаются ли transaction IDs, serialization, UTXO, DB, wallet backups и RPC | Добавлены golden vectors, state equality, migration/recovery и consumer compatibility checks |
| 8. Mining and economics | Не смешаны ли Stratum Bridge, miner agent и pool; доказана ли ASIC совместимость | Разделены bridge, ASIC qualification и pool accounting; добавлен реальный reward maturity + PQ spend flow |
| 9. Testing and evidence | Не выдаются ли smoke tests, старые CI или документационные примеры за E2E | Требуются fresh baseline, multi-node monetary E2E, реальные logs/results и актуальные CI |
| 10. Simplicity and delivery | Не создаём ли лишние framework/PR/рефакторинги и не блокируем ли независимую работу | Добавлены non-goals, targeted tests, параллельная работа с одним владельцем integration branch и один implementation PR |

### Проверка актуальности документа

- Документ создан в отдельной ветке от Qaspa master `d32b0316c63b20b87f9bd3341f498c777317cc72`, то есть после интеграции восстановления сервисов PR #17.
- Документ не меняет runtime code, consensus parameters, dependencies или genesis.
- PR #16 остаётся отдельным источником аудиторских findings; его исторический base SHA не используется как база этой ветки.
- Приведённые upstream/Qaspa SHAs в разделе 2 — исторические anchors предыдущего сравнения. Перед implementation требуется обновить оба HEAD и выполнить полный local Git inventory.
- Десять ревизий документа не являются десятью ревизиями реализации и не заменяют независимое ревью кода.



### 2.5. Проверенные HEAD при создании Draft PR (2026-12-04)

После того как доступ к GitHub App для `qaspa-org` был предоставлен, удалось создать отдельную ветку и повторно проверить актуальные refs:

| Объект | Проверенный SHA |
|---|---|
| Qaspa `master` на 2026-12-04 | `d32b0316c63b20b87f9bd3341f498c777317cc72` |
| Rusty Kaspa `master` на 2026-12-04 | `68cf8a51ff7c39a82b85d85c85eb818a51c2b6d1` |
| Эта documentation branch после десяти ревизий | `56cd4c3a933b4e15f68c1ea1df803a582b438c6e` |

Новая ветка создана непосредственно от Qaspa master `d32b0316`. Следовательно, документ включает текущее восстановление сервисов PR #17 в своей базовой истории. Ветка не меняет master.

