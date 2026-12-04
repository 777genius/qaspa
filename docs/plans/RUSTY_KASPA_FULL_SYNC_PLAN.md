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



# Часть II. Детальная миграционная спецификация

Эта часть превращает архитектурный план в исполнимую последовательность миграции. Она намеренно отделяет уже подтверждённые свойства текущего исходного кода от решений, которые должны быть приняты только после полного анализа upstream diff.

## 20. Подтверждённые исходные особенности Qaspa, влияющие на миграцию

Следующие наблюдения получены чтением исходников Qaspa master `d32b0316` при расширении плана. Они являются **снимком baseline**, а не утверждением о том, что эти особенности останутся после реализации.

### 19.1. Network identity сейчас не является отдельной Qaspa NetworkType

В текущем `consensus/core/src/network.rs` перечислены четыре типа:
- `Mainnet`;
- `Testnet`;
- `Devnet`;
- `Simnet`.

В текущих преобразованиях:
- `NetworkType::Mainnet` отображается на `Prefix::Mainnet`;
- `NetworkType::Testnet` отображается на `Prefix::Testnet`;
- `FromStr` распознаёт только `mainnet`, `testnet`, `simnet`, `devnet`;
- ошибка для invalid prefix в коде говорит об ожидаемом prefix `kaspa`.

Следовательно, network identity — не мелкая настройка одного параметра. Она проходит через:
- consensus core;
- addresses;
- network ID parsing/serialization;
- RPC;
- WASM bindings;
- CLI;
- wallet;
- bridge;
- services;
- explorer;
- configuration defaults.

**Миграционное следствие:** нельзя просто добавить Qaspa enum variant в одном файле и считать проблему решённой. Нужна полная матрица consumers и compatibility tests. Решение о том, должен ли Qaspa иметь отдельный NetworkType или отдельный NetworkId/chain identifier поверх существующих типов, принимается после изучения всех downstream consumers и форматов. Не менять wire/serialization representation без явного плана.

### 19.2. MAINNET_PARAMS использует upstream Kaspa genesis и DNS seeders

В текущем `consensus/core/src/config/params.rs`:
- `MAINNET_PARAMS.net` задаётся как `NetworkId::new(NetworkType::Mainnet)`;
- `MAINNET_PARAMS.genesis` ссылается на `GENESIS`;
- `MAINNET_PARAMS.dns_seeders` содержит домены Kaspa mainnet;
- `coinbase_payload_script_public_key_max_len` равен 150;
- `mldsa_master_activation` выставлен в `ForkActivation::always()`.

Текущий `consensus/core/src/config/genesis.rs` определяет `GENESIS` как унаследованный main-network genesis constant с timestamp, bits, nonce, DAA score, payload и hash. Само имя `GENESIS` не делает его Qaspa genesis.

**Миграционное следствие:** в интеграционной ветке нельзя принимать upstream `MAINNET_PARAMS` или `GENESIS` как финальные настройки Qaspa. Нужно отдельно спроектировать и протестировать уникальный genesis/network identity до любого public mainnet release. Это не следует решать случайной заменой DNS списка или изменением только имени сети.

### 19.3. PQ mass и script limits уже отличаются от стандартных upstream предположений

В текущем Qaspa:
- `crypto/txscript/src/lib.rs` устанавливает `MAX_SCRIPT_ELEMENT_SIZE = 2500`;
- в script engine подключён `kaspa_mldsa`;
- ML-DSA public key в mass test представлен как 1,316-byte script public key;
- ML-DSA signature script в mass test представлен как 2,424 bytes;
- `consensus/core/src/mass/mod.rs` содержит отдельный ML-DSA transaction mass test;
- `MAINNET_PARAMS` использует `mass_per_tx_byte = 1`, `mass_per_script_pub_key_byte = 2`, `mass_per_sig_op = 800`, `max_block_mass = 2,000,000`;
- coinbase miner script limit при этом остаётся 150 bytes.

Текущий тест transaction mass проверяет приблизительные границы и расчётное число ML-DSA transactions per block. Он не заменяет реальный benchmark полного блока, propagation, signature verification, mempool memory и coinbase payout.

**Миграционное следствие:** при переносе upstream mass/limits необходимо сравнить не только формулы, но и все взаимосвязанные значения. Нельзя переносить mass implementation и оставлять старые параметры без повторного расчёта. Нельзя считать, что увеличение block mass автоматически компенсирует PQ signature overhead.

### 19.4. Общий signer API не равен доказанному PQ wallet path

Текущий `consensus/core/src/sign.rs` содержит публичные helper functions, документированные и реализованные как Schnorr signing/verification helpers. В `crypto/txscript/src/lib.rs` ML-DSA verification подключена в script engine, но это не доказывает, что каждый wallet/CLI construction path корректно выбирает PQ script, строит правильную signature script и не вызывает generic Schnorr signer.

**Миграционное следствие:** migration audit должен пройти полный call graph от wallet account/key selection до transaction construction, sighash, signature script, consensus validation, mempool admission и block inclusion. Не считать наличие ML-DSA opcode или primitive достаточным.

### 19.5. Текущая stealth/privacy документация содержит более широкие обещания, чем доказанные свойства

В `docs/PRIVACY_AND_QUANTUM_STRATEGY.md` описана гибридная модель master ML-DSA + ephemeral ECC/stealth. Её нужно сверить с текущим кодом, особенно с тем, что stealth spending использует secp256k1/Schnorr.

**Миграционное следствие:** план синхронизации не должен превращать документированную будущую архитектуру в утверждение о фактически работающей и PQ-safe функции. Каждая privacy/PQ claim должна ссылаться на code path и тест.

## 21. Migration dependency graph: правильный порядок изменений

Не все подсистемы независимы. Следующая последовательность задаёт реальные зависимости и запрещает опасное смешение.

```text
Baseline + recovery + complete inventory
                  |
                  v
       Toolchain / workspace / deps
                  |
                  v
       Common types / network identity
                  |
          +-------+--------+
          |                |
          v                v
     P2P transport     Serialization
          |                |
          +-------+--------+
                  |
                  v
       Consensus core / DAG / DAA
                  |
          +-------+--------+
          |                |
          v                v
    UTXO + pruning     Script engine
          |                |
          +-------+--------+
                  |
                  v
      Transaction validation / mempool
                  |
          +-------+--------+
          |                |
          v                v
     Transaction mass   Coinbase/rewards
          |                |
          +-------+--------+
                  |
                  v
       Wallet + ML-DSA spend path
                  |
          +-------+--------+
          |                |
          v                v
      Mining/Stratum    RPC/SDK/services
          |                |
          +-------+--------+
                  |
                  v
         Multi-node monetary E2E
                  |
                  v
        Independent review + release
```

Это не означает, что все задачи выполняются строго последовательно. Например, P2P audit, wallet call-graph analysis, bridge review и upstream commit classification могут выполняться параллельно. Но нельзя объединять и принимать dependent code paths до завершения их базовых contracts.

### 20.1. Compatibility contract перед интеграцией

Перед изменением подсистемы зафиксировать её входные/выходные contracts:
- публичные Rust types и traits;
- serialized formats;
- consensus-visible semantics;
- network/API message shape;
- feature flags;
- error semantics;
- resource limits;
- persisted state;
- callers/downstream consumers.

Для каждого contract указать: unchanged, additive-compatible, breaking-but-migrated, или consensus-changing. Не начинать адаптацию downstream callers до того, как upstream API change понятен и зафиксирован.

## 22. Фаза A — подготовка рабочей интеграционной среды

### A1. Синхронизировать refs

Получить свежие:
- Qaspa master;
- Rusty Kaspa master;
- upstream release tags;
- Qaspa tags;
- все Qaspa sync branches;
- open PR heads/bases;
- upstream merge commits.

Сохранить SHA и время получения. Сверить branch protection, required checks и default branch. Не использовать локальные refs, которые могли устареть.

### A2. Создать изолированную рабочую среду

- Отдельный clone Qaspa для интеграции.
- Отдельный upstream remote.
- Отдельный integration branch от актуального Qaspa master.
- Отдельный recovery clone/bundle.
- Не использовать существующие рабочие каталоги других незавершённых задач как место интеграции.
- Не выполнять destructive cleanup до подтверждения recovery.
- Не копировать credentials и локальные секреты.

### A3. Зафиксировать baseline build/test

Записать:
- Rust toolchain;
- OS/architecture;
- cargo version;
- используемые features;
- команды;
- pass/fail/ignored counts;
- время выполнения;
- артефакты и логи;
- существующие failures.

Baseline tests запускать на исходном Qaspa commit до изменений. Если полный набор слишком дорог, сначала выполнить минимальный build и критические targeted suites, затем продолжить остальной baseline параллельно с независимым аудитом.

### A4. Проверить восстановление

В отдельном временном каталоге:
- восстановить Qaspa bundle;
- проверить HEAD и refs;
- сравнить tree hashes;
- убедиться, что исходные commits доступны;
- проверить наличие сервисных источников и PR #17 recovery materials.

**Gate A:** интеграционная среда и recovery воспроизводимы; baseline сохранён; master не менялся.

## 23. Фаза B — полный inventory и выбор стратегии merge

### B1. Построить commit graph

Локально выполнить:
- merge-base detection;
- `git log --graph --decorate --oneline`;
- Qaspa-only commits;
- upstream-only commits;
- merge commits;
- branch ancestry;
- tags/release ancestry.

Если общий предок изменился или обнаружилось несколько merge bases, остановить автоматическую интеграцию и разобраться с историей.

### B2. Построить полный file inventory

Для обоих диапазонов получить:
- добавленные файлы;
- удалённые файлы;
- переименования;
- изменённые файлы;
- binary/LFS assets;
- submodules;
- generated files;
- lockfiles;
- workflows;
- docs;
- test fixtures.

Сравнивать не только paths, но и file content/behavior. Одинаковый путь может быть изменён в разных местах файла без текстового conflict.

### B3. Разбить commits на логические серии

Рекомендуемые группы:
1. security and input validation;
2. P2P/protocol;
3. consensus/DAG/DAA;
4. UTXO/mempool/coinbase;
5. mass/fees;
6. serialization/storage/IBD;
7. wallet/RPC/SDK;
8. mining/bridge;
9. dependencies/toolchain;
10. tests/docs/CI.

Сохранять mapping commit -> group -> affected files. Не объединять несвязанные серии только ради меньшего числа коммитов.

### B4. Выбрать integration method

Предпочтительно сохранить merge ancestry upstream. До применения:
- сделать test merge в disposable worktree;
- получить конфликтный список;
- определить, можно ли разрешить конфликты без изменения consensus;
- проверить изменения, которые Git сливает автоматически, но которые имеют разные semantics.

Если общий merge делает невозможным безопасный контроль:
- оставить integration branch от Qaspa;
- переносить логические upstream changesets по группам;
- сохранять upstream commit SHA в commit message/decision log;
- не переписывать upstream authorship;
- обеспечить возможность воспроизвести последовательность.

Не создавать одновременно несколько конкурирующих integration branches без необходимости.

### B5. Inventory gate

Каждый upstream commit должен быть:
- связан с конкретной file change;
- классифицирован;
- привязан к тесту/evidence или объяснению SKIP;
- проверен на влияние на Qaspa-only code.

Каждый Qaspa-only commit должен иметь решение о сохранении/адаптации/замене и доказательство, что его нужное поведение осталось.

**Gate B:** inventory закрыт; все изменения имеют решение; неизвестных удалений и неучтённых Qaspa-only функций нет.

## 24. Фаза C — workspace, dependency graph и общие типы

### C1. Workspace migration

Сверить Cargo workspace:
- members;
- default-members;
- package versions;
- crate names;
- path dependencies;
- feature propagation;
- target-specific dependencies;
- build scripts;
- workspace lints;
- profiles.

Сохранить Qaspa-specific crates и сервисные manifests. Не удалять временно неиспользуемый crate, если он является частью MVP или восстановленной интеграции.

### C2. Dependency migration

Для каждого обновления:
- old/new version;
- direct/transitive;
- security rationale;
- API break;
- MSRV;
- native requirements;
- WASM support;
- FFI behavior;
- license/advisory;
- impact on reproducible build.

Сначала обновлять минимальный необходимый dependency set. Большие unrelated refresh откладывать.

### C3. Общие типы и constants

Проверить:
- Hash/ID types;
- amount units;
- network types;
- address prefix;
- script versions;
- block/transaction version;
- activation wrappers;
- consensus constants;
- error types.

Не допускать неоднозначного значения типа `Mainnet`, которое может означать Qaspa mainnet или Kaspa mainnet. Если типы должны быть разными, изменения должны пройти через все serialization/API/CLI consumers.

### C4. Build gates

- `cargo metadata --locked`;
- workspace check;
- affected crate tests;
- clippy/lints;
- native build;
- WASM check/build;
- FFI build/tests;
- lockfile consistency.

Точные команды адаптировать к текущим workflow, не вводить дублирующие build systems.

**Gate C:** workspace graph целостен; Qaspa crates сохранены; общие types согласованы; build targets проходят.

## 25. Фаза D — сетевой слой и P2P

### D1. Transport layer

Переносить изменения по:
- framing;
- read/write limits;
- request/response lifecycle;
- timeout handling;
- backpressure;
- async cancellation;
- connection close;
- peer state.

Для каждого изменения проверить, что оно не нарушает обработку больших PQ transactions и допустимых блоков.

### D2. Message bounds

Установить единый источник правды для:
- maximum P2P message;
- maximum block payload;
- maximum transaction payload;
- maximum decompressed payload;
- maximum parent count;
- nested/collection count;
- per-peer in-flight requests;
- memory budget.

Лимиты должны быть согласованы между decoder, protocol handler, transaction validator, block validator и storage. Нельзя проверять размер только после полной аллокации.

### D3. Peer behavior

Проверить:
- invalid peer data;
- duplicate announcements;
- invalid parent references;
- excessive requests;
- timeouts;
- connection storms;
- banned peer reconnect;
- peer scoring;
- shutdown/restart.

### D4. Security tests

Каждый parser/decoder path тестировать:
- empty;
- minimum;
- exact maximum;
- maximum + 1;
- truncated;
- malformed length;
- integer overflow boundary;
- compressed oversized input;
- repeated/nested payload;
- cancellation mid-read.

### D5. Compatibility tests

Сравнить old/new nodes на:
- handshake;
- version negotiation;
- block relay;
- transaction relay;
- peer discovery;
- reconnect;
- reject behavior.

Если wire protocol version изменён, явно задать совместимую комбинацию Qaspa versions. Не соединять узлы, которые могут принимать несовместимые consensus rules, под видом обычной protocol compatibility.

**Gate D:** внешние сообщения ограничены до опасной аллокации; P2P security tests проходят; допустимый Qaspa traffic работает.

## 26. Фаза E — consensus, DAG и state transition

Это самый рискованный участок миграции. Изменения здесь объединять только небольшими логическими блоками.

### E1. Создать consensus reference corpus

До переноса сохранить:
- genesis block/hash;
- representative headers;
- valid/invalid blocks;
- fork/reorg sequences;
- DAA windows;
- merge sets;
- pruning proof samples;
- coinbase/reward examples;
- transaction/UTXO state snapshots.

Для каждого sample записать точный ожидаемый результат на старом Qaspa и объяснить, должен ли он остаться неизменным.

### E2. Переносить DAG primitives отдельно

Порядок:
1. data structures and indexes;
2. GHOSTDAG ordering;
3. merge-set selection;
4. reachability;
5. virtual state;
6. block processing pipeline;
7. pruning interactions.

После каждого блока запускать unit/property tests и сравнивать reference vectors. Не переносить весь consensus crate одной непрозрачной заменой.

### E3. DAA and difficulty

Проверить:
- sample windows;
- timestamp median;
- target calculation;
- compact target conversion;
- overflow/saturation;
- difficulty bounds;
- blockrate parameters;
- activation boundary;
- historical parameters.

Использовать фиксированные исторические окна и тесты на граничных значениях. Не тестировать DAA только на случайно сгенерированной короткой цепи.

### E4. Activation logic

Составить список всех fork/feature activation flags:
- upstream features;
- Qaspa features;
- deprecated flags;
- always/never activations;
- activation DAA scores.

Для каждого указать:
- network;
- activation value;
- consensus effect;
- wallet/RPC visibility;
- migration requirements.

Не переносить upstream activation scores. Не выставлять новую feature в `always()` только для удобства теста, если это влияет на реальную сеть.

### E5. Pruning

Проверить:
- pruning point selection;
- proof generation/verification;
- historical block availability;
- UTXO commitment;
- restart and resync;
- boundary conditions;
- proof incompatibility.

Новые invariants upstream переносить, если они исправляют корректность/безопасность. Qaspa-specific pruning assumptions должны быть пересмотрены на больших script/UTXO sizes.

### E6. Differential consensus gate

Для каждого corpus item:
- старый Qaspa result;
- новая интеграция result;
- expected equality/difference;
- reason;
- tests.

Любая необъяснённая разница — gate failure. Не исправлять её изменением expected value без разбора.

**Gate E:** DAG/DAA/state transitions детерминированы; Qaspa consensus parameters сохранены; нет необъяснённого divergence.

## 27. Фаза F — transaction, scripts, signatures и UTXO

### F1. Transaction model

Сверить:
- transaction version;
- input/output layout;
- outpoint;
- sequence/locktime;
- payload/subnetwork;
- script public key;
- signature script;
- tx ID/hash;
- serialization;
- limits.

Сначала адаптировать shared types, затем consumers. Не менять поля и порядок сериализации в рамках «рефакторинга».

### F2. Script engine

Проверить:
- opcode dispatch;
- stack limits;
- element limits;
- script length;
- operation count;
- signature op counter;
- conditional execution;
- error mapping;
- script version;
- cache keys;
- sighash behavior.

Убедиться, что upstream additions не переиспользуют Qaspa-specific opcode values или наоборот. Для каждого custom opcode документировать activation, encoding, cost и failure semantics.

### F3. ML-DSA script path

Отдельно пройти:
1. key format and parameter set;
2. public key encoding;
3. signature encoding;
4. pushdata length encoding;
5. opcode recognition;
6. sighash/domain separation;
7. verification implementation;
8. failure semantics;
9. sigop/compute cost;
10. cache behavior;
11. transaction mass;
12. block validation;
13. wallet signer;
14. hardware/offline signer support, если входит в scope.

Не кэшировать положительную verification result по неполному ключу: cache identity должна включать все данные, влияющие на результат. Проверить, что signature cache не смешивает ML-DSA и Schnorr entry types.

### F4. PQ downgrade tests

Тестировать не только happy path, но и попытки:
- использовать Schnorr signature для PQ output;
- изменить script version;
- заменить opcode;
- подменить key level;
- обрезать/добавить байты;
- повторно использовать signature для другого sighash;
- вызвать legacy signer из generic wallet API;
- передать invalid PQ transaction через RPC/mempool;
- получить mining payout на output, который нельзя PQ-spend.

### F5. UTXO lifecycle

Проверить полный жизненный цикл:
- create output;
- accept block;
- index UTXO;
- maturity;
- spend validation;
- mempool admission;
- block inclusion;
- UTXO deletion;
- reorg rollback;
- restart/recovery.

Для PQ output проверить, что UTXO stores enough script/version/key metadata for future validation without relying on wallet-local data.

### F6. Coinbase

Отдельно проверить:
- coinbase payload size;
- miner script size;
- miner payout address/script;
- Qaspa emission;
- miner reward;
- maturity;
- coinbase exclusion from mempool;
- PQ payout construction;
- coinbase serialization.

Текущий лимит `coinbase_payload_script_public_key_max_len = 150` несовместим по порядку величины с прямым размещением 1,312-byte ML-DSA public key в таком поле. Не делать вывод, что весь coinbase должен содержать ключ: изучить допустимый компактный commitment/anchor design, его binding to spend authority, revocation/rotation semantics и consensus verification cost. Решение требует security review и owner approval до genesis freeze.

**Gate F:** transaction lifecycle корректен; coinbase/reward можно реально получить и PQ-spend; downgrade невозможен; UTXO совпадает на узлах.

## 28. Фаза G — mass, fee и ресурсная экономика

### G1. Согласовать все mass dimensions

Не сводить mass к serialized bytes. Раздельно проверить:
- transaction byte size;
- script public key byte cost;
- signature/script execution cost;
- sigops;
- storage mass;
- contextual mass;
- block mass;
- mempool/template simplification.

Проверить, где upstream меняет формулы, где меняет параметры, а где меняет только API. Не переносить одну часть без зависимых частей.

### G2. PQ benchmarks

Использовать реальные подписанные транзакции, не только векторы с нулевыми bytes. Минимальный corpus:
- ML-DSA Level 2;
- Level 3 и 5, если заявлена поддержка;
- one input / many inputs;
- one output / many outputs;
- change output;
- maximum permitted payload;
- large script;
- malformed/invalid signature.

Измерить:
- actual serialized size;
- calculated mass;
- verification time;
- CPU under parallel validation;
- mempool memory;
- network propagation;
- fee estimate vs actual acceptance.

### G3. Block capacity and DoS

Не выводить throughput из простого деления max block mass на unit transaction mass. Реальный block capacity зависит от:
- coinbase;
- parent/header/merge-set overhead;
- contextual/storage mass;
- signature verification CPU;
- P2P propagation;
- mempool constraints;
- transaction dependency patterns.

Benchmark realistic blocks and adversarial mixes. Проверить, что злоумышленник не может заполнить block/mempool дешёвыми для отправителя, но дорогими для узла transactions.

### G4. Fee consistency

Wallet, RPC, mempool и consensus должны использовать согласованную mass model. Проверить:
- fee estimation;
- fee floor;
- dust/storage penalties;
- change creation;
- insufficient fee rejection;
- overflow;
- rounding;
- fee display units.

**Gate G:** mass/fees детерминированы, PQ overhead корректно учитывается, resource bounds подтверждены benchmarks/tests.

## 29. Фаза H — serialization, protocol, database и IBD

### H1. Serialization inventory

Для каждого формата записать:
- Rust type;
- encoding (borsh/serde/protobuf/custom);
- version marker;
- byte order;
- length prefix;
- canonicalization;
- compatibility expectations;
- hash/ID dependence.

Изменения, влияющие на hash, transaction ID, signature hash или consensus encoding, — consensus-sensitive.

### H2. Golden vectors

Сохранить old Qaspa vectors для:
- block header;
- block;
- transaction;
- outpoint;
- script public key;
- signature script;
- ML-DSA key/signature;
- stealth output;
- RPC messages;
- wallet serialization.

Для совместимых сценариев bytes должны совпадать. Для намеренно изменённых форматов нужны explicit versioning and migration tests.

### H3. Database schema

Проверить:
- schema version;
- key/value layout;
- column families;
- indexes;
- pruning metadata;
- UTXO representation;
- transaction index;
- address index;
- cache persistence;
- migration path.

Нельзя открывать production datadir новой версией без подтверждённой migration policy. Для MVP предпочтительнее поддержать clean reindex/rebuild, если это дешевле и безопаснее, чем сложная in-place migration. Но это решение должно учитывать размер chain data и user recovery.

### H4. IBD and chunking

Проверить:
- request/response size;
- chunk boundaries;
- resume token/state;
- partial data;
- retry/idempotency;
- peer disconnect;
- validation before persistence;
- pruning proof verification;
- UTXO state consistency.

Если переносится Protocol v11/chunked IBD, обеспечить, что старые/новые Qaspa nodes либо согласованно negotiate, либо отказываются от несовместимого режима. Нельзя молча трактовать частично полученный chunk как валидный объект.

### H5. Restart and recovery

Сценарии:
- shutdown cleanly;
- process kill;
- disk full;
- partial write;
- corrupted index;
- interrupted IBD;
- node restart;
- reindex;
- restore from snapshot, если поддерживается.

**Gate H:** формат/IDs стабильны там, где должны; DB recovery and fresh IBD pass; все nodes приходят к одному state.

## 30. Фаза I — wallet, CLI, RPC и сервисы

### I1. Wallet API audit

Найти все пути:
- account creation;
- key derivation;
- address generation;
- address parsing;
- UTXO discovery;
- signer selection;
- transaction construction;
- fee estimation;
- signing;
- broadcast;
- confirmation;
- recovery/export/import.

Проверить generic signer fallback и убедиться, что тип account/output однозначно выбирает допустимый алгоритм подписи.

### I2. PQ end-to-end wallet flow

Обязательный сценарий:
1. Создать PQ wallet.
2. Сохранить backup.
3. Получить Qaspa address.
4. Получить mining reward на совместимый PQ output.
5. Дождаться maturity.
6. Просканировать UTXO.
7. Построить spend.
8. Рассчитать fee/mass.
9. Подписать ML-DSA.
10. Проверить локально.
11. Отправить через RPC.
12. Получить mempool acceptance.
13. Включить в блок.
14. Подтвердить на другом узле.
15. Закрыть wallet.
16. Восстановить из backup.
17. Убедиться, что spent/unspent state корректен.

### I3. RPC/API compatibility

Для каждого изменённого method:
- request/response schema;
- field optionality;
- error code;
- pagination;
- network context;
- subscriptions;
- version support.

Обновить CLI, WASM SDK и services в той же логической интеграции, если они используют изменённый контракт. Не оставлять «почти совместимый» RPC, который компилируется, но возвращает неправильную сеть или пустые UTXOs.

### I4. Services из PR #17

Для explorer/API/indexer/socket/pool/faucet:
- определить реальные RPC calls;
- проверить Qaspa network ID/prefix;
- проверить address parsing;
- проверить block/tx IDs;
- проверить schema assumptions;
- проверить service startup against updated node;
- проверить reconnect/resync;
- проверить отсутствие утечки stealth metadata.

Не переписывать сервисы. Изменять только сломанные/необходимые adapters и contracts.

**Gate I:** CLI/wallet/service users используют правильную Qaspa network и выполняют реальные сценарии; PQ receive/send/restore E2E проходит.

## 31. Фаза J — mining, Stratum и reward qualification

### J1. Разделить компоненты

Проверять отдельно:
1. Node mining/template API.
2. Stratum Bridge.
3. ASIC client.
4. Pool/share accounting (если используется).
5. Miner payout/coinbase.
6. Wallet receipt/spend.

Успех одного компонента не доказывает успех всей цепочки.

### J2. Bridge security migration

Перенести upstream security fixes, затем проверить:
- path normalization;
- allowed file roots;
- request validation;
- websocket/HTTP lifecycle;
- close behavior;
- resource cleanup;
- metrics label cardinality;
- connection caps;
- logging redaction;
- malformed client requests.

### J3. ASIC compatibility

Проверить минимум один реальный поддерживаемый ASIC/client protocol path. Записать:
- device/client model and firmware;
- bridge version;
- Qaspa node SHA;
- job format;
- difficulty/target;
- accepted/rejected share behavior;
- stale job behavior;
- block submission;
- accepted block hash.

Не использовать только simulator для финального hardware claim.

### J4. Monetary qualification

Самый важный сценарий:
`ASIC -> Stratum Bridge -> Qaspa node -> accepted block -> Qaspa coinbase -> maturity -> PQ wallet discovery -> ML-DSA spend -> second node confirmation`.

Если coinbase payout пока не может быть безопасно представлен PQ output, этот gate не пройден и mainnet release не квалифицирован. Не подменять реальный payout обычным test faucet, если проверяется именно mining reward path.

## 32. Фаза K — rollout, rollback и управление версиями

### K1. Integration checkpoints

Создавать checkpoints после:
- workspace/deps;
- P2P;
- consensus;
- transaction/UTXO;
- mass/serialization;
- storage/IBD;
- wallet/RPC;
- mining;
- final E2E.

Каждый checkpoint должен иметь:
- commit SHA;
- список включённых upstream changesets;
- Qaspa changes preserved/adapted;
- tests run;
- known limitations;
- recovery point.

### K2. Rollback strategy

До изменения persisted formats:
- rollback к предыдущему бинарнику должен оставаться возможен для тестовых данных;
- если DB schema несовместима, новая версия должна явно отказать с понятной ошибкой, а не пытаться читать её как старую;
- сохранять backup datadir перед миграцией;
- не допускать частичного schema migration без version marker/atomicity.

Для consensus-changing changes rollback не равен возврату бинарника: если новые правила уже активированы или блоки приняты по новой политике, старый узел может разделиться с сетью. Поэтому:
- не активировать consensus changes на shared testnet без заранее согласованного activation;
- тестировать upgrade/downgrade boundary;
- фиксировать минимальную совместимую версию узла;
- иметь explicit network upgrade procedure;
- не обещать обратную совместимость там, где её нет.

### K3. Testnet rollout

Сначала private multi-node testnet:
- все узлы на одной интеграционной версии;
- разные ОС/архитектуры;
- fresh datadirs;
- upgrade from baseline;
- peer churn;
- block/tx load;
- PQ monetary flow;
- mining flow;
- restart/recovery.

Затем при необходимости ограниченный публичный testnet. Не требуется искусственно вводить многомесячный период, но нельзя сокращать критический monetary/security qualification.

### K4. Release candidate

Создать reproducible release candidate:
- pinned source SHA;
- pinned toolchain;
- locked dependencies;
- build provenance;
- checksums;
- release notes;
- network parameters;
- genesis hash;
- supported protocol versions;
- known limitations;
- rollback/upgrade instructions.

Не публиковать mainnet-ready claims до прохождения gates и независимого review.

## 33. Фаза L — финальный adversarial audit

Проверять не только «работает ли нормальный сценарий», но и как система ломается.

### L1. Потеря средств
- неправильно вычисленный sighash;
- неверный script version;
- transaction ID mismatch;
- incorrect UTXO deletion/restore;
- fee underestimation;
- coinbase maturity bypass;
- reward calculation overflow;
- wallet restore mismatch.

### L2. PQ downgrade
- legacy signer выбран для PQ account;
- PQ output принимается Schnorr path;
- неизвестный script version fallback;
- malformed key interpreted as legacy;
- signature length truncation;
- level mismatch;
- invalid ML-DSA treated as success.

### L3. Consensus split
- different network defaults;
- different activation score;
- DAA boundary;
- timestamp boundary;
- pruning proof mismatch;
- serialization difference;
- arithmetic overflow;
- nondeterministic iteration/order;
- database reconstruction mismatch.

### L4. Network/DoS
- oversized message;
- decompression bomb;
- parent-count flood;
- peer churn;
- mempool flood;
- signature verification exhaustion;
- huge scripts;
- unbounded metrics labels;
- stuck/half-closed connections.

### L5. Mining/reward
- stale job accepted incorrectly;
- invalid share credited;
- wrong difficulty target;
- duplicate payout;
- wrong network address;
- coinbase script truncated;
- reward mismatch;
- bridge submits block to wrong network.

Каждая найденная проблема получает severity, reproduction, affected version, fix, regression test и status. Critical/high issues нельзя закрывать одной ссылкой на CI.

## 34. Таблица миграционных транзакций по подсистемам

Эта таблица задаёт порядок внесения изменений и условия завершения каждого логического блока.

| Change set | Prerequisite | Основной diff | Targeted evidence | Rollback concern |
|---|---|---|---|---|
| M0 baseline | Нет | refs, recovery, test baseline | restore/hash checks | recovery integrity |
| M1 workspace | M0 | Cargo/deps/toolchain | metadata/build | dependency lock |
| M2 common types | M1 | types/constants/network abstractions | serialization/API tests | type compatibility |
| M3 P2P | M2 | transport/limits/peer lifecycle | fuzz/resource/interoperability | protocol compatibility |
| M4 DAG/DAA | M2 | consensus internals | deterministic vectors | consensus split |
| M5 tx/scripts | M4 | transaction/script/signature logic | script/tx vectors | spend validity |
| M6 UTXO/mempool | M5 | admission/state transitions | double-spend/reorg | persisted state |
| M7 mass/fees | M5+M6 | mass/fee formulas and params | golden mass/benchmark | fee compatibility |
| M8 storage/IBD | M3+M4+M6 | DB/pruning/chunk sync | fresh sync/recovery | schema rollback |
| M9 wallet/RPC | M5+M7+M8 | sign/build/lookup/APIs | receive/send/restore | user backup/API |
| M10 mining | M2+M5+M6+M7 | bridge/template/payout | ASIC/reward E2E | reward correctness |
| M11 services | M2+M8+M9 | adapters/indexer/UI services | service integration | API compatibility |
| M12 final | M0-M11 | fixes/docs/release artifacts | full matrix/review | network upgrade |

Нумерация — dependency order, а не требование делать отдельный PR на каждый change set. Все change sets входят в одну контролируемую integration campaign.

## 35. Практический commit discipline

Рекомендуемые логические commit prefixes:
- `sync(upstream): ...` — upstream changeset integration;
- `adapt(consensus): ...` — Qaspa consensus adaptation;
- `adapt(p2p): ...` — P2P adaptation;
- `preserve(pq): ...` — PQ preservation/fix;
- `preserve(privacy): ...` — privacy preservation/fix;
- `test(sync): ...` — regression/differential tests;
- `docs(sync): ...` — inventory/decision records.

Каждый commit должен:
- иметь понятный scope;
- ссылаться на upstream SHA(s), если переносит upstream change;
- содержать минимально необходимые изменения;
- не смешивать unrelated formatting/refactor;
- сохранять passing targeted tests для соответствующей подсистемы;
- не включать временные workaround без expiry/issue.

Не требуется дробить каждую строку на отдельный commit. Цель — bisectability и reviewability без излишней бюрократии.

## 36. Migration decision record — минимальный шаблон

Для каждого consensus/PQ/serialization/security decision достаточно одной короткой записи:

```text
Decision ID:
Date:
Affected upstream commit(s):
Affected Qaspa commit(s)/files:
Subsystem:
Observed upstream behavior:
Observed Qaspa behavior:
Risk if copied unchanged:
Chosen action: PORT / ADAPT / KEEP-QASPA / REPLACE / SKIP
Reason:
Consensus impact:
PQ/privacy impact:
Data/API compatibility:
Tests/evidence:
Reviewer:
Unresolved limitations:
```

Не создавать отдельный ADR на каждое trivial API rename. Decision record обязателен только для решений, которые меняют semantics, security, compatibility или требуют осознанного отказа от upstream fix.

## 37. Дополнительные acceptance gates по фазам

### Gate 0 — Recovery
- [ ] обе истории доступны;
- [ ] refs и bundles проверены;
- [ ] PR #17 service work inventory сохранён;
- [ ] baseline tests зафиксированы.

### Gate 1 — Inventory
- [ ] полный upstream commit inventory;
- [ ] полный Qaspa-only inventory;
- [ ] all file changes accounted;
- [ ] semantic overlap review;
- [ ] все SKIP обоснованы.

### Gate 2 — Network identity
- [ ] Qaspa network ID/prefix design выбран;
- [ ] mainnet genesis не наследуется случайно;
- [ ] DNS seeds принадлежат Qaspa;
- [ ] RPC/CLI/wallet/services используют правильную сеть;
- [ ] cross-network address rejection tests PASS.

### Gate 3 — P2P
- [ ] decoder bounds до опасной аллокации;
- [ ] peer lifecycle tests PASS;
- [ ] protocol compatibility tests PASS;
- [ ] no unbounded resource path found.

### Gate 4 — Consensus
- [ ] reference vectors;
- [ ] deterministic DAA/GHOSTDAG;
- [ ] block validity;
- [ ] pruning proof;
- [ ] activation map;
- [ ] no unexplained divergence.

### Gate 5 — Money/PQ
- [ ] coinbase and reward;
- [ ] UTXO lifecycle;
- [ ] ML-DSA verify;
- [ ] downgrade rejection;
- [ ] mass/fees;
- [ ] mature reward spend.

### Gate 6 — Storage/IBD
- [ ] fresh sync;
- [ ] interrupted sync;
- [ ] restart;
- [ ] recovery/reindex;
- [ ] state equality.

### Gate 7 — Wallet/mining/services
- [ ] wallet restore;
- [ ] PQ send/receive;
- [ ] bridge and ASIC;
- [ ] service adapters;
- [ ] no incompatible API assumptions.

### Gate 8 — Final
- [ ] CI required checks PASS;
- [ ] 10 review rounds on actual implementation;
- [ ] independent APPROVED;
- [ ] release artifacts reproducible;
- [ ] owner accepts explicit unresolved tradeoffs.

## 38. Что не делать во время миграции

Чтобы не превратить работу в over-engineering:
- не переписывать весь consensus ради красивой архитектуры;
- не вводить новый abstraction layer, если текущие traits/interfaces достаточны;
- не создавать второй wallet implementation;
- не заменять RocksDB без измерений;
- не внедрять новый event bus/queue только ради sync;
- не создавать отдельный framework для decision records;
- не переносить весь Kaspa product surface, если Qaspa MVP его не использует;
- не реализовывать все covenant features;
- не реализовывать будущую полную приватность в этой задаче;
- не переписывать explorer/services;
- не создавать много PR для одной репозитории;
- не считать количество review rounds мерой качества без закрытия findings.

Вместо этого: один source of truth для каждого contract, короткие decision records только для важных решений, targeted tests и одна интеграционная ветка.

## 39. Приоритеты, если обнаружатся непредвиденные проблемы

Если во время миграции появляется новый finding:

1. **Critical security / fund loss / consensus split:** немедленно остановить интеграцию затронутого блока; продолжать независимые направления.
2. **High correctness issue:** локализовать, добавить regression test, исправить до следующего dependent gate.
3. **Medium compatibility issue:** исправить в текущей фазе, если затрагивает MVP; иначе зафиксировать и обосновать.
4. **Low maintenance/refactor:** не расширять scope, если нет прямой пользы.
5. **Future feature request:** отложить за пределы sync campaign.

Никакое ожидание CI/runner не является причиной прекращать независимый анализ, review или подготовку тестов. Но нельзя обходить обязательные checks или объявлять незавершённую проверку успешной.

## 40. Как обновлять этот план во время реальной миграции

План является живым документом, но не должен становиться журналом каждого действия.

Обновлять его только при:
- изменении baseline;
- изменении выбранной migration strategy;
- обнаружении нового consensus/PQ/security invariant;
- изменении scope;
- решении владельца;
- появлении важного unresolved risk;
- завершении большого gate.

Подробные коммиты и тестовые результаты остаются в GitHub history/PR checks. В документе хранить summary, ссылки и принятые решения.

## 41. Финальный критерий успешной миграции

Успешная миграция — это не просто новая версия Rusty Kaspa в Qaspa и не только зелёный CI.

Это состояние, в котором:
1. Qaspa содержит актуальную и поддерживаемую upstream technical base.
2. Все необходимые upstream security/correctness changes учтены.
3. Ни одна полезная Qaspa-only функция не потеряна без явного решения.
4. Qaspa genesis/network/economics определены независимо от Kaspa.
5. Consensus одинаков на всех узлах одной версии Qaspa.
6. Все заявленные PQ-protected funds действительно требуют ML-DSA на consensus level.
7. Небезопасные legacy/stealth paths не маскируются под PQ security.
8. Transaction mass/fees учитывают фактический размер и стоимость PQ operations.
9. Wallet, mining, bridge, RPC и services работают на одном согласованном наборе contracts.
10. Fresh sync, restart, recovery, mining reward и PQ spend подтверждены реальными E2E.
11. Независимый review закрывает критические findings.
12. Оставшиеся ограничения явно известны и приняты, а не скрыты за зелёным CI.

**Итоговое правило миграции:** ни upstream, ни Qaspa не получают безусловного приоритета. Сохраняется правильное поведение и доказанные свойства обеих сторон; любое изменение сетевой семантики требует явного решения и тестового доказательства.


## 42. Детальная матрица compatibility и migration safety

### 41.1. Network identity propagation matrix

Отдельно проследить каждый слой, который может принимать или формировать network identity:

| Layer | Проверить | Неприемлемый результат |
|---|---|---|
| `NetworkType` / `NetworkId` | parsing, equality, suffix, display | Qaspa silently aliases Kaspa mainnet |
| Borsh/Serde | enum/tag representation, persisted values | existing IDs reinterpret |
| Address `Prefix` | encode/decode, stealth prefix | Qaspa address accepted as Kaspa or vice versa |
| Consensus params | network -> Params mapping | Qaspa gets upstream mainnet defaults |
| CLI/config | names, defaults, validation | command defaults to Kaspa network |
| RPC | network field and default ports | clients connect to wrong chain |
| WASM SDK | exported enum/string mappings | browser wallet derives wrong prefix |
| Wallet database | stored network/account metadata | wallet opens on wrong network |
| Bridge/miner | payout validation and node selection | reward submitted to wrong network |
| Services/explorer | index namespace and address parsing | data from different chains mixed |

Добавление нового enum variant — потенциально breaking change для Borsh, WASM, generated TypeScript and consumers. До реализации проверить конкретную serialization behavior. Если добавление variant влияет на persisted values, выбрать append-only/explicit encoding strategy и добавить compatibility tests. Не менять discriminant order случайно.

### 41.2. Upgrade matrix

Для каждой release candidate версии подготовить матрицу:

| Old node | New node | Expected behavior |
|---|---|---|
| old Qaspa | old Qaspa | baseline |
| new Qaspa | new Qaspa | supported |
| old Qaspa | new Qaspa | explicit protocol compatibility or clean reject |
| new Qaspa | old Qaspa | explicit compatibility or clean reject |
| wrong-network Kaspa | Qaspa | reject / never share chain identity |
| mismatched consensus activation | Qaspa | refuse unsafe mixed consensus |

Нельзя допускать, чтобы старый узел принимал блоки, которые новый узел считает invalid, или наоборот, без заранее объявленного activation protocol. Если совместимость не поддерживается, узлы должны корректно отклонять соединение/режим, а не молча синхронизировать разные правила.

### 41.3. Persisted data compatibility

Каждую persisted structure разделить на:
- consensus data;
- derived indexes;
- cache;
- wallet secrets/metadata;
- service/indexer data.

Для каждой определить:
- source of truth;
- rebuildability;
- version marker;
- migration required?;
- rollback allowed?;
- corruption handling.

Derived indexes обычно можно rebuild, если это предусмотрено и документировано. Consensus state и wallet secrets требуют отдельного безопасного пути. Не считать, что все RocksDB data одинаково disposable.

### 41.4. Arithmetic and monetary invariants

Для всех amount/mass/difficulty calculations проверить:
- единицы измерения и conversions;
- checked arithmetic vs saturating/wrapping;
- integer width;
- rounding direction;
- division by zero;
- maximum supply;
- subsidy boundaries;
- fee accumulation;
- sum of outputs vs inputs;
- storage mass calculations;
- compact target parsing;
- DAA window math.

Особое внимание — разнице между «overflow prevented» и «overflow handled with correct consensus result». Saturating arithmetic не автоматически корректна для денежного правила. Любое изменение арифметики должно иметь boundary vectors и ожидаемый результат.

## 43. Подробный порядок выполнения одного upstream changeset

Каждый логический upstream changeset проходит одинаковый короткий workflow:

1. **Discover:** получить commit metadata, parent, changed files и patch.
2. **Context:** прочитать предшествующие commits, related PR discussion и issue, если они нужны для понимания intent.
3. **Map:** связать changed files с Qaspa files/callers/tests.
4. **Classify:** определить PORT/ADAPT/KEEP-QASPA/REPLACE/SKIP/REVIEW.
5. **Risk:** определить consensus, security, PQ, privacy, data/API и performance impact.
6. **Plan:** перечислить минимальные необходимые изменения и targeted tests.
7. **Apply:** перенести changeset или адаптировать его в интеграционной ветке.
8. **Review diff:** проверить, что патч не захватил несвязанные изменения.
9. **Test:** запустить targeted suite и соответствующие differential vectors.
10. **Record:** записать commit mapping, decision, evidence и unresolved limitations.

Если один upstream commit затрагивает несколько независимых подсистем, его можно разделить на logical patches, но mapping к исходному SHA должен сохраниться. Если несколько commits образуют атомарный fix, переносить их вместе и документировать зависимость.

## 44. Migration freeze points

Некоторые решения после определённого этапа становятся дорогими для изменения. Их нужно явно freeze-ить.

| Freeze point | Что фиксируется | Когда |
|---|---|---|
| F0: source baseline | исходные refs and recovery | до любых изменений |
| F1: chain identity | NetworkId, prefix, genesis design, seeds | до public network test |
| F2: PQ spend format | parameter set, script/output format, signature rules | до final monetary E2E |
| F3: economics | emission, reward, maturity, DAA/blockrate | до genesis freeze |
| F4: serialization | consensus-critical encoding and IDs | до release candidate |
| F5: protocol compatibility | supported protocol versions | до multi-node qualification |
| F6: release | binary SHA, params, genesis hash, checksums | до mainnet launch |

Freeze не означает, что решение никогда нельзя менять. Он означает, что изменение после freeze требует explicit migration analysis, обновлённого test corpus и owner approval. Не использовать freeze как повод преждевременно принимать решение без evidence.

## 45. Migration test corpus: конкретная структура

Сохранить fixtures в существующей тестовой структуре, не создавать отдельный framework без необходимости. Логически corpus должен включать:

### 44.1. Network fixtures
- Qaspa genesis;
- expected network ID and prefix;
- Kaspa mainnet identity negative fixture;
- Qaspa test/dev network identity;
- wrong-network address examples.

### 44.2. Consensus fixtures
- valid header/block;
- invalid PoW;
- timestamp boundaries;
- DAA windows;
- parent-count boundaries;
- merge-set examples;
- reorg/fork sequences;
- pruning proof valid/invalid;
- activation boundary blocks.

### 44.3. Transaction fixtures
- standard Schnorr (legacy behavior only where permitted);
- ML-DSA valid;
- ML-DSA invalid;
- wrong level;
- wrong script version;
- truncated/oversized key and signature;
- multi-input;
- multi-output;
- maximum permitted payload;
- coinbase;
- coinbase submitted to mempool;
- double-spend;
- fee/mass boundaries.

### 44.4. Wallet fixtures
- create/restore;
- seed/key derivation;
- PQ master metadata;
- address derivation;
- unsigned transaction;
- signed transaction;
- invalid signer selection;
- spent/unspent state;
- backup compatibility.

### 44.5. Storage fixtures
- empty DB;
- baseline DB;
- upgraded DB;
- interrupted IBD;
- corrupted derived index;
- recovery/reindex;
- version mismatch.

Для каждого fixture фиксировать source commit, encoding, expected result и owner. Не хранить real user private keys или mainnet secrets в tests.

## 46. Quality gates: что означает PASS

Чтобы избежать ложноположительного результата, каждый gate должен иметь доказательство нужного уровня.

| Evidence | Что доказывает | Чего не доказывает |
|---|---|---|
| cargo check | компиляция выбранного target | runtime correctness |
| unit test | локальное поведение | multi-node consensus |
| integration test | взаимодействие ограниченного набора компонентов | production safety |
| fuzz campaign | устойчивость исследованных input paths | отсутствие всех bugs |
| benchmark | измеренное performance на заданной машине/workload | universal TPS |
| multi-node E2E | конкретный сценарий между узлами | все protocol cases |
| differential vectors | совпадение заданных результатов | полная эквивалентность сети |
| independent code review | найденные/не найденные замечания reviewer | formal proof |
| external crypto audit | review scope конкретной реализации | безопасность всего продукта |
| reproducible build | воспроизводимость артефакта | correctness of consensus |

Итоговый отчёт должен ссылаться на конкретный evidence type. Не писать просто «E2E passed», если реально прошёл только RPC smoke test.

## 47. Реальные риски и stop conditions по этапам

Stop condition применяется только к затронутой подсистеме. Независимые части продолжаются.

| Finding | Остановить | Продолжать |
|---|---|---|
| Qaspa genesis/network identity unresolved | public network/release qualification | upstream audit, P2P hardening, tests |
| PQ spend bypass found | PQ wallet/monetary release gate | unrelated upstream sync, build, docs |
| Consensus divergence | affected consensus merge and testnet rollout | dependency audit, bridge review, service inventory |
| DB migration corruption | storage cutover | stateless code work, test preparation |
| P2P DoS regression | P2P gate and network rollout | wallet review, mass analysis |
| ASIC mismatch | mining qualification | consensus, wallet, RPC |
| CI queued | no work is stopped | all independent tasks |
| Noncritical docs/test issue | affected doc/test gate | other independent phases |

Не использовать глобальный статус blocked, если есть независимая полезная работа. Для каждого stop condition записывать конкретный reproduction, affected component, owner/action и recovery plan.

## 48. PR review protocol для плана и реализации

### 47.1. Review этого documentation PR

Ревьюер должен проверить:
- полноту phases;
- отсутствие противоречий;
- корректность подтверждённых baseline facts;
- достаточность migration ordering;
- отсутствие ненужной архитектуры;
- ясность owner decisions;
- наличие тестовых gates;
- что документ не утверждает production readiness.

### 47.2. Review implementation PR

Review разделить на:
- history/completeness;
- security fixes;
- consensus semantics;
- PQ and privacy;
- state/data migration;
- API and services;
- mining/reward;
- test evidence.

Критические consensus/PQ changes должны иметь reviewer, не являвшийся автором соответствующего переноса. Не назначать reviewers автоматически; запросить независимое ревью по правилам владельца.

### 47.3. Review findings

Каждый finding:
- severity;
- exact file/line;
- affected behavior;
- reproduction/evidence;
- recommended fix;
- regression test;
- resolution commit;
- verification result.

Не закрывать finding словами «исправлено» без ссылки на diff/test. Не оставлять критический finding как TODO в момент merge.

## 49. Десять дополнительных ревизий расширенной миграционной спецификации

Эти проходы применяются к добавленным разделам 19–47. Они дополняют первоначальные десять проходов плана; это не замена десяти ревизий реальной реализации.

1. **Source-grounding pass:** проверить конкретные исходные файлы/параметры, не перепутать документированные планы с реализованным кодом.
2. **Dependency-order pass:** проверить, что каждая migration phase выполняется после своих prerequisites.
3. **Network identity pass:** проверить NetworkType/NetworkId, prefix, Borsh/WASM/CLI/wallet/services consumers.
4. **Consensus safety pass:** проверить genesis, activation, DAA, coinbase, UTXO и pruning freeze points.
5. **PQ spend pass:** проверить end-to-end call graph, signer, script, signature, mass, coinbase payout и downgrade tests.
6. **Privacy pass:** проверить stealth semantics, Schnorr limitation, view tags, scanning and metadata claims.
7. **Data migration pass:** проверить serialization, IDs, DB schema, recovery, rollback and upgrade matrix.
8. **Mining pass:** проверить раздельно node, bridge, ASIC, pool, payout и reward-to-spend flow.
9. **Evidence pass:** проверить, что каждое PASS claim имеет правильный evidence type и не завышает результат.
10. **Scope/simplicity pass:** убрать ненужные frameworks, extra PRs, refactors и speculative features; оставить только шаги, необходимые для безопасной полной синхронизации.

### Результаты ревизии расширенной части

- Добавлены реальные baseline observations по `NetworkType`, `MAINNET_PARAMS`, `GENESIS`, coinbase script limit, ML-DSA script/mass tests и generic Schnorr signer helpers.
- Уточнено, что добавление Qaspa network enum может затронуть Borsh/WASM/API consumers и не должно делаться только в одном файле.
- Разделены protocol compatibility и consensus compatibility.
- Добавлены freeze points для genesis, PQ format, economics, serialization и release.
- Добавлены rollback rules с явным предупреждением, что rollback consensus после activation не эквивалентен rollback бинарника.
- Добавлен конкретный migration test corpus.
- Добавлено различие evidence levels, чтобы не выдавать compile/smoke/benchmark за E2E/security proof.
- Добавлены scoped stop conditions: блокируется затронутый этап, но не независимая работа.
- Добавлен PR review protocol для документа и будущей реализации.
- Проверено, что дополнительные шаги не требуют отдельного migration framework или множества PR.



## 50. Source-level migration map: concrete paths to inspect

The following path map was checked against the recursive Git trees for Qaspa master `d32b0316` and upstream `68cf8a51`. It is an inspection map, not a statement that every listed file changed in the compared commit range. During implementation, regenerate it from the then-current trees.

### 49.1. Consensus and transaction core

| Qaspa path / area | Upstream comparison | Migration focus |
|---|---|---|
| `consensus/core/src/config/params.rs` | Same path | Qaspa network/economics/activation/mass values vs upstream structure |
| `consensus/core/src/config/genesis.rs` | Same path | Qaspa genesis must be independently frozen |
| `consensus/core/src/network.rs` | Same path | NetworkType/NetworkId/Prefix and serialized consumers |
| `consensus/core/src/constants.rs` | Same path | block/tx/script limits and constants |
| `consensus/core/src/mass/mod.rs` | Same path; upstream also has `mass/units.rs` | Mass algorithm and unit abstractions; preserve PQ costs |
| `consensus/core/src/sign.rs` | Same path | Legacy helpers vs ML-DSA script enforcement |
| `consensus/core/src/hashing/sighash.rs` | Same path | Sighash compatibility and PQ domain separation |
| `consensus/core/src/tx.rs` | Same path | Transaction/UTXO model and bounds |
| `consensus/client/src/transaction.rs` | Same path | Client serialization/transaction compatibility |
| `consensus/client/src/utxo.rs` | Same path | UTXO client representation |
| `consensus/client/src/sign.rs` | Same path | Client signing helpers and signer routing |
| `consensus/client/src/signing.rs` | Qaspa path present; compare upstream tree | Signing abstraction and caller compatibility |
| `consensus/src/pipeline/*` | Same subsystem | Validation pipeline ordering and consensus context |
| `consensus/src/processes/transaction_validator/*` | Same subsystem | Isolated/header/UTXO-context validation |
| `consensus/src/processes/pruning_proof/*` | Same subsystem | Proof build/apply/validate |
| `consensus/src/model/stores/*` | Same subsystem | Persistent consensus state and migration |

### 49.2. Qaspa-specific cryptography and wallet paths

Qaspa tree includes these unique or Qaspa-specific areas that must be explicitly inventoried and preserved where required:

- `crypto/mldsa/` — ML-DSA implementation wrapper, parameters, keypair, master derivation, signing and verification.
- `crypto/mldsa-ffi/` — C/Go FFI surface and header/example.
- `crypto/stealth/` — ECDH, key derivation, sender/receiver, fuzz targets, property tests and benchmarks.
- `crypto/txscript/tests/integration_mldsa.rs`.
- `crypto/txscript/tests/mldsa_transactions_e2e.rs`.
- `crypto/txscript/tests/stealth_transactions.rs`.
- `wallet/keys/src/keypair_mldsa.rs`.
- `wallet/core/src/account/variants/mldsa_master.rs`.
- `wallet/core/src/account/variants/stealth.rs`.
- `wallet/core/src/tx/generator/stealth_signer.rs`.
- `wallet/core/src/tx/generator/stealth_change.rs`.
- `wallet/core/src/utxo/stealth_handler.rs`.
- `wallet/core/src/tests/account_mldsa_master.rs`.
- `wallet/core/src/tests/mldsa_master_payload.rs`.
- `wallet/core/src/tests/stealth_payload_migration.rs`.
- `wallet/core/src/tests/stealth_unlock_address.rs`.
- ML-DSA/stealth wallet fuzz targets and corpus.

These files are not disposable merely because upstream lacks an equivalent path. They must be mapped to their upstream insertion points and downstream callers. Some may be retained as-is; others may need adaptation to changed upstream wallet signer/UTXO APIs.

### 49.3. Upstream-only additions requiring explicit review

The recursive tree comparison shows examples of paths present upstream but not in the Qaspa tree baseline:

- `consensus/client/src/covenant.rs`;
- `consensus/core/src/hashing/covenant_id.rs`;
- `consensus/core/src/mass/units.rs`;
- `consensus/core/src/utxo/pre_toccata.rs`;
- `consensus/core/src/utxo/utxo_entry.rs`;
- `crypto/txscript/src/covenants.rs`;
- `indexes/utxoindex/src/stores/covenant_ids.rs`;
- `indexes/utxoindex/src/stores/db_metadata.rs`;
- `indexes/utxoindex/src/stores/script_public_keys.rs`;
- `mining/src/mempool/check_transaction_limits.rs`;
- `protocol/flows/src/ibd/proof.rs`;
- `protocol/flows/src/ibd/trusted_data.rs`;
- `protocol/flows/src/v10/*` IBD/pruning request modules;
- `rpc/core/src/model/utxo_cursor.rs`;
- `rpc/grpc/core/src/convert/utxo_cursor.rs`;
- upstream wallet transaction storage and UTXO sync modules.

These are examples from the tree, not a complete list of the 172-commit diff. Each must be inspected for intent and dependency. In particular:
- covenant files must be evaluated as a coherent feature set, not copied piecemeal;
- UTXO storage additions may affect DB schema and wallet/indexer assumptions;
- IBD proof/flow additions may depend on protocol version negotiation and pruning invariants;
- UTXO cursor APIs may require synchronized RPC, gRPC, wallet and service updates;
- mempool transaction limit modules may contain relevant security fixes even if their API differs.

### 49.4. Bridge paths

Qaspa and upstream both contain the bridge tree, including:
- `bridge/src/client_handler.rs`;
- `bridge/src/stratum_context.rs`;
- `bridge/src/stratum_listener.rs`;
- `bridge/src/stratum_server.rs`;
- `bridge/src/share_handler.rs`;
- `bridge/src/prom.rs`;
- `bridge/src/net_utils.rs`;
- `bridge/src/kaspaapi.rs`;
- configuration and static dashboard assets.

Because the bridge is inherited and also a Qaspa mining integration point, compare the complete upstream bridge diff. Preserve Qaspa payout/network changes while porting relevant security fixes. Test bridge/node API compatibility after both sides are integrated.

### 49.5. How to use this map

For each path:
1. Confirm it exists in current HEAD(s).
2. Determine whether it changed in the selected upstream range.
3. Identify Qaspa-only additions/deletions.
4. Trace direct callers and public API consumers.
5. Identify tests and fixtures.
6. Record the decision and evidence.
7. Re-run the map after upstream HEAD changes.

Do not hard-code this snapshot as the permanent migration checklist. The full Git inventory is the source of truth.


## 51. Финальные десять проверок полной расширенной версии документа

После добавления source-level path map выполнена финальная проверка документа целиком. Эти проверки относятся к полноте и внутренней согласованности migration plan; они не являются проверкой runtime implementation.

| Pass | Проверка | Результат |
|---|---|---|
| 1 | Baseline consistency: Qaspa/upstream SHA, PR #16/#17 context, branch origin | Сверено; исторические SHA помечены как snapshot, текущие HEAD нужно обновить перед implementation |
| 2 | Completeness: upstream-only и Qaspa-only inventory, удаления, переименования, tree paths | Добавлен source-level map; полный commit/file inventory остаётся обязательной фазой локального Git audit |
| 3 | Network identity: NetworkType, NetworkId, Prefix, Borsh, WASM, RPC, wallet, services | Добавлена propagation matrix и предупреждение о enum/serialization compatibility |
| 4 | Consensus: genesis, params, activation, DAA, GHOSTDAG, pruning, rewards | Разделены технический перенос и consensus policy; добавлены freeze points и differential gates |
| 5 | PQ: primitive, signer call graph, script validation, coinbase, mass, downgrade | Добавлены concrete signer/script/coinbase checks; Schnorr fallback запрещён для PQ-protected funds |
| 6 | Privacy: stealth ECDH, view tags, spend semantics, metadata | Реальные privacy claims отделены от roadmap; текущая Schnorr-based spend limitation обозначена |
| 7 | Storage/data: serialization, transaction IDs, UTXO, DB schema, IBD, recovery | Добавлены golden fixtures, versioning, upgrade matrix и rollback limits |
| 8 | Mining: node, bridge, ASIC, pool, payout and spend | Разделены компоненты и добавлен полный reward-to-PQ-spend qualification flow |
| 9 | Evidence: build, unit, fuzz, benchmark, differential, multi-node, review | Добавлена evidence matrix; compile/smoke не приравниваются к E2E/security proof |
| 10 | Scope and simplicity: unnecessary frameworks, PRs, speculative features | Оставлена одна integration campaign; нет требования переписывать сервисы, wallet или storage без доказанной причины |

### Проверки структуры и source map

- Проверено, что документ содержит 51 numbered sections.
- Проверена парность fenced code blocks.
- Source map сверён с recursive Git trees Qaspa и upstream; tree responses не были truncated.
- Отдельно перечислены Qaspa-specific ML-DSA/stealth paths и upstream-only covenant/IBD/UTXO additions как предметы review, а не автоматического переноса.
- Документ остаётся одним Markdown-файлом; runtime code и consensus параметры не менялись.
- Полный local Git diff, build/test baseline и реализационные gates остаются задачами будущей implementation campaign.



# Часть III. Исполнимая программа миграции и технические runbooks

Эта часть добавляет операционную конкретику: что именно должен сделать интегратор, в каком порядке, какие артефакты оставить, какие команды использовать как шаблоны, какие результаты проверить и при каких условиях переходить к следующей фазе. Команды ниже являются шаблонами для локального clone; перед запуском сверить актуальные package names, workflow scripts и branch names. Не запускать destructive команды над единственной копией проекта.

## 52. Единая структура рабочей области миграции

Рабочая область должна быть простой и воспроизводимой. Не требуется новый orchestration framework.

Рекомендуемая структура вне tracked source tree:

```text
qaspa-sync-work/
  qaspa/                  # clone Qaspa, integration branch
  rusty-kaspa/            # read-only upstream clone
  recovery/
    qaspa.bundle
    qaspa-refs.txt
    upstream.bundle
    upstream-refs.txt
    baseline-manifest.txt
  audit/
    baseline/
    upstream-commits/
    qaspa-commits/
    file-inventory/
    overlap/
    decisions/
    test-results/
    benchmarks/
  fixtures/
    consensus/
    transactions/
    wallet/
    storage/
  artifacts/
    build/
    logs/
    e2e/
```

Правила:
- `recovery/` создаётся до любых reset/rebase/merge.
- `audit/` содержит результаты анализа, но не приватные ключи и не пользовательские datadirs.
- `fixtures/` содержит только синтетические/публичные данные.
- `artifacts/` может быть большим и не должен попадать в Git.
- В каждом отчёте указывать SHA исходника, SHA integration commit, toolchain и команду.
- Не хранить API tokens, SSH private keys, wallet seeds, mainnet credentials или приватные config в этой структуре.

## 53. Bootstrap runbook: точная последовательность подготовки

### 53.1. Получить исходные репозитории

Шаблон команд:

```bash
mkdir -p qaspa-sync-work/{recovery,audit,fixtures,artifacts}
git clone https://github.com/qaspa-org/qaspa.git qaspa-sync-work/qaspa
git clone https://github.com/kaspanet/rusty-kaspa.git qaspa-sync-work/rusty-kaspa
cd qaspa-sync-work/qaspa
git remote -v
git fetch --all --tags --prune
```

Для upstream clone:
- убедиться, что origin указывает на официальный `kaspanet/rusty-kaspa`;
- не пушить в upstream;
- добавить Qaspa remote только при необходимости для read-only сравнения;
- не путать fork remotes и deployment remotes.

### 53.2. Сохранить refs

```bash
git bundle create ../recovery/qaspa.bundle --all
git show-ref > ../recovery/qaspa-refs.txt
git status --short --branch > ../recovery/qaspa-status.txt
git log --graph --decorate --oneline --all -n 300 > ../recovery/qaspa-history.txt
```

В upstream clone выполнить аналогично для bundle/refs/history.

Проверить bundle:
```bash
git bundle verify ../recovery/qaspa.bundle
git bundle list-heads ../recovery/qaspa.bundle
```

Проверка только существования bundle недостаточна: восстановить его в отдельный temporary clone и сравнить refs/HEAD/tree hash.

### 53.3. Проверить незакоммиченные данные

- `git status --porcelain=v2`;
- `git stash list`;
- `git worktree list --porcelain`;
- `git submodule status --recursive`;
- `git ls-files -o --exclude-standard`;
- отдельно проверить ignored paths, перечисленные в `.gitignore`, если они могут содержать source recovery.

Не добавлять ignored `repos/`, .env, local database, node_modules, build output или credentials в integration commit автоматически. Сначала определить происхождение и принадлежность данных.

### 53.4. Зафиксировать manifest

Создать текстовый manifest:
- repo URL;
- branch;
- commit SHA;
- commit timestamp;
- tree SHA;
- Rust version;
- Cargo version;
- OS/arch;
- submodule SHAs;
- active PRs;
- clean/dirty status;
- recovery bundle SHA256.

**Gate 53:** чистые/грязные изменения известны; recovery bundle восстановлен; нет неучтённых worktrees/stashes/ignored source artifacts.

## 54. Full history audit runbook

### 54.1. Проверка merge base

Шаблон:
```bash
git merge-base --all qaspa/master upstream/master
git log --graph --oneline --decorate --boundary qaspa/master...upstream/master
```

Если merge bases несколько, выяснить, почему история имеет criss-cross merges. Не выбирать произвольно один.

### 54.2. Списки commits

```bash
git log --reverse --format='%H %P %ad %s' --date=iso-strict <BASE>..upstream/master > audit/upstream-commits.txt
git log --reverse --format='%H %P %ad %s' --date=iso-strict <BASE>..qaspa/master > audit/qaspa-commits.txt
```

Для каждого merge commit проверить все parents. Commit count без parent topology недостаточен.

### 54.3. Полный diff inventory

```bash
git diff --find-renames --find-copies --name-status <BASE>..upstream/master > audit/upstream-files.txt
git diff --find-renames --find-copies --name-status <BASE>..qaspa/master > audit/qaspa-files.txt
git diff --stat <BASE>..upstream/master > audit/upstream-stat.txt
git diff --stat <BASE>..qaspa/master > audit/qaspa-stat.txt
```

Отдельно:
- binary files;
- LFS objects;
- submodule changes;
- generated files;
- Cargo.lock;
- workflow changes;
- deleted files;
- file mode changes.

Не использовать только diffstat. Для consensus/security paths сохранить полный patch и контекст.

### 54.4. Semantic overlap

Сформировать три списка:
1. Same path changed on both sides.
2. Upstream-only paths.
3. Qaspa-only paths.

Для каждого same-path файла определить:
- overlapping line ranges;
- independent changes in different functions;
- public API changes;
- invariant changes;
- test changes;
- whether automatic merge is semantically safe.

**Gate 54:** все commits и paths имеют stable IDs; количество файлов и additions/deletions получено локально без API truncation; каждый same-path consensus/PQ/security file назначен reviewer.

## 55. Migration decision ledger: минимальная форма и правила

Один TSV/CSV/Markdown table достаточно. Не строить отдельную базу решений.

Обязательные поля:
- `change_id`;
- `upstream_sha`;
- `qaspa_sha`;
- `path`;
- `subsystem`;
- `upstream_intent`;
- `qaspa_intent`;
- `semantic_overlap`;
- `consensus_impact`;
- `pq_impact`;
- `privacy_impact`;
- `data_api_impact`;
- `decision`;
- `test_id`;
- `reviewer`;
- `status`.

Статусы:
- `unreviewed`;
- `reviewing`;
- `accepted-for-port`;
- `adaptation-required`;
- `preserve-qaspa`;
- `skip-approved`;
- `implemented`;
- `verified`.

Не использовать статус `done`, если тест не выполнен. `skip-approved` требует причины, особенно для security fixes.

## 56. Практическая последовательность integration commits

Рекомендуемый порядок логических commits:

1. `sync: record upstream and qaspa baseline`
2. `sync: update workspace and compatible dependencies`
3. `adapt(network): preserve qaspa network identity contracts`
4. `sync(p2p): port transport hardening`
5. `sync(protocol): integrate compatible protocol and IBD changes`
6. `sync(consensus): port non-policy DAG correctness fixes`
7. `adapt(consensus): reconcile qaspa consensus parameters`
8. `sync(utxo): integrate state and validation fixes`
9. `sync(mempool): port admission and resource protections`
10. `adapt(txscript): preserve and reconcile qaspa script extensions`
11. `adapt(pq): integrate ML-DSA validation and signer contracts`
12. `adapt(mass): reconcile transaction and storage mass`
13. `sync(storage): migrate pruning and database compatibility`
14. `sync(wallet): adapt upstream wallet and UTXO APIs`
15. `sync(rpc): adapt protocol and service consumers`
16. `sync(mining): integrate bridge and template fixes`
17. `test(sync): add differential and multi-node monetary E2E`
18. `docs(sync): record decisions and limitations`

Это ориентир, а не требование создавать 18 пустых коммитов. Объединять соседние шаги допустимо, если они образуют один reviewable changeset и тесты локализуют регрессии. Не объединять consensus policy, PQ format и unrelated refactors в один большой коммит.

## 57. Подробный playbook для разрешения конфликтов

### 57.1. До редактирования

Для каждого конфликтного файла:
1. Открыть Qaspa baseline version.
2. Открыть upstream baseline version.
3. Открыть общий ancestor version.
4. Прочитать полный commit context обеих сторон.
5. Найти callers и trait implementations.
6. Найти tests/fixtures.
7. Определить, затрагивает ли код consensus, serialization, state, PQ или security.

### 57.2. Во время разрешения

- Не использовать массовое `accept theirs` для consensus/crypto.
- Не использовать массовое `accept ours` для security fixes.
- Не удалять failing tests, чтобы merge стал зелёным.
- Не менять expected values без причины.
- Не менять public API без поиска всех callers.
- Не заменять checked arithmetic на saturating arithmetic автоматически.
- Не увеличивать limits без анализа resource cost.
- Не сохранять старую реализацию только потому, что она уже есть.
- Не принимать upstream новую функцию только потому, что она новее.

### 57.3. После разрешения

- Просмотреть итоговый файл целиком, а не только conflict markers.
- Проверить `git diff --check`.
- Проверить отсутствие conflict markers.
- Запустить targeted tests.
- Запустить relevant downstream crate checks.
- Сравнить behavior vectors.
- Обновить decision ledger.

### 57.4. Conflict acceptance record

Для high-risk file сохранить:
- before/after SHA;
- upstream commit(s);
- Qaspa commit(s);
- выбранная реализация;
- почему альтернативы отвергнуты;
- tests;
- независимый reviewer.

## 58. Подробная миграция NetworkType, NetworkId и address Prefix

Эта миграция должна быть отдельной до интеграции wallet/services, так как network identity влияет на большое число consumers.

### 58.1. Сначала построить полный consumer graph

Поискать usages:
- `NetworkType`;
- `NetworkId`;
- `Prefix`;
- `NetworkId::new`;
- `NetworkId::with_suffix`;
- `FromStr`;
- `TryFrom<Prefix>`;
- `default_rpc_port`;
- `default_json_rpc_port`;
- `NetworkType::iter`;
- network serialization/deserialization;
- network-specific address parsing.

Consumer categories:
- consensus;
- CLI;
- RPC;
- gRPC/wRPC;
- WASM;
- wallet;
- address crate;
- bridge;
- services;
- explorer/indexer;
- tests/fixtures;
- config examples.

### 58.2. Выбрать representation

До кода сравнить минимум:
- new explicit `QaspaMainnet`/network type;
- unique chain/network identifier layered over upstream type;
- explicit Qaspa prefix and network mapping while retaining generic network type.

Оценивать:
- serialization compatibility;
- enum discriminants;
- Borsh/WASM bindings;
- RPC schema;
- wallet database compatibility;
- address prefix collision;
- testnet/devnet behavior;
- third-party SDK ergonomics.

Не выбирать вариант только потому, что он требует меньше строк.

### 58.3. Implementation order

1. Define canonical network identity type.
2. Define address prefix and encode/decode rules.
3. Add explicit conversion tests.
4. Add RPC/CLI parsing.
5. Add WASM serialization tests.
6. Update wallet network metadata.
7. Update bridge network selection.
8. Update service configuration.
9. Add negative cross-network tests.
10. Only then switch Qaspa mainnet configuration.

### 58.4. Required tests

- Qaspa mainnet address round-trip.
- Qaspa testnet address round-trip.
- Kaspa mainnet address rejected by Qaspa-specific parser where intended.
- Qaspa address rejected by Kaspa-specific parser where intended.
- network ID round-trip through Borsh/Serde/RPC/WASM.
- wallet database retains network identity.
- CLI default is explicit and never silently chooses Kaspa mainnet.
- bridge cannot send a Qaspa payout to a Kaspa network node by accidental default.

**Gate:** all consumers resolve the same chain identity and no serialization ambiguity remains.

## 59. Подробная миграция Genesis и consensus parameters

### 59.1. Inventory every consensus parameter

Для каждой field в `Params`:
- value;
- source (upstream default / Qaspa override);
- consensus-visible?;
- activation-dependent?;
- network-specific?;
- used by wallet/miner?;
- test vector;
- decision owner.

Не ограничиваться `MAINNET_PARAMS`: testnet/devnet/simnet overrides также влияют на тесты и возможные публичные сети.

### 59.2. Build a parameter diff

Сравнить:
- max block mass;
- max inputs/outputs;
- max script public key length;
- max signature script length;
- coinbase payload limits;
- mass coefficients;
- storage mass parameter;
- blockrate;
- GHOSTDAG K;
- DAA windows;
- timestamp tolerance;
- pruning depth;
- finality depth;
- merge depth;
- coinbase maturity;
- subsidy/emission fields;
- activation flags;
- PoW target limits.

Каждое отличие должно быть объяснено. Не все отличия нужно сохранять навсегда: некоторые Qaspa изменения могут быть экспериментальными или некорректными. Но их нельзя удалять без проверки.

### 59.3. Genesis creation workflow

1. Freeze chosen network identity.
2. Freeze emission/reward rules.
3. Freeze PQ output/coinbase design.
4. Freeze block/DAA parameters.
5. Construct genesis transactions and payload.
6. Compute merkle root.
7. Compute UTXO commitment.
8. Compute genesis header hash.
9. Validate PoW target/nonce.
10. Recompute using independent code path/tool.
11. Add fixed expected vectors.
12. Verify every supported node build returns the same genesis.
13. Verify wallet/CLI/services display the same network and genesis hash.
14. Publish a genesis manifest for review before mainnet.

Не генерировать final genesis до решения coinbase PQ format. Не менять genesis после launch без отдельного protocol migration; в обычной модели genesis immutable.

### 59.4. Genesis manifest

Хранить:
- network ID;
- address prefix;
- genesis hash;
- merkle root;
- UTXO commitment;
- timestamp;
- bits/target;
- nonce;
- DAA score;
- initial payload;
- emission/subsidy rule version;
- activation map;
- software commit;
- generation tool commit;
- independent recomputation result.

**Gate:** Qaspa mainnet не использует случайно Kaspa genesis/defaults; параметры проверены независимым способом.

## 60. Подробная миграция ML-DSA и PQ transaction format

### 60.1. Algorithm/parameter decision

Зафиксировать:
- FIPS 204 implementation and version;
- ML-DSA parameter set;
- public key/signature exact lengths;
- domain separation;
- message prehash policy, если применяется;
- serialization;
- script version/opcode;
- verification cost model;
- wallet backup compatibility.

Не смешивать parameter sets в одном неразмеченном byte format. Level должен быть явно связан с key/script representation.

### 60.2. Script/output format

Сравнить:
- direct public key in script;
- compact commitment/anchor;
- separate key registration/authority output;
- delegation/rotation design.

Для каждого варианта проверить:
- binding to spend authority;
- replay/domain separation;
- revocation and key rotation;
- recovery if master key lost;
- consensus verification complexity;
- output size;
- UTXO storage mass;
- coinbase script limit;
- wallet scanning;
- upgrade path.

Не внедрять master-anchor только ради уменьшения размера без доказательства, что spend authority невозможно подменить/отозвать неверно.

### 60.3. Sighash and domain separation

Проверить, что ML-DSA signature commits to:
- correct transaction fields;
- input index;
- previous output/script context;
- amount/value context where required by design;
- network/chain domain if protocol specifies;
- script version;
- hash type;
- signature algorithm and parameter set.

Не переиспользовать Schnorr sighash assumptions без анализа. Изменение sighash меняет spend semantics и должно быть версионировано/протестировано.

### 60.4. Script engine execution

Проверить:
- opcode cost;
- maximum signature length;
- maximum public key length;
- stack element limits;
- script length;
- malformed pushdata;
- sigop counter;
- cache identity;
- parallel verification;
- failure/error mapping.

ML-DSA verification cost нельзя приравнивать к одному дешёвому Schnorr sigop без benchmark. Если используется единый sigop abstraction, его weight должен быть обоснован измерениями и защищать от CPU DoS.

### 60.5. Wallet signer routing

Wallet должен выбирать signer по output/script type, не по эвристике наличия ключа:
- PQ output -> ML-DSA signer only;
- legacy output -> legacy signer only if policy permits;
- unknown script -> explicit unsupported error;
- invalid PQ metadata -> fail closed.

Generic signer API не должен silently downgrade. Добавить тесты, где в wallet одновременно есть PQ и legacy keys, а input script однозначно выбирает нужный signer.

### 60.6. Coinbase/PQ payout

Рассмотреть отдельно:
- miner script field size;
- coinbase payload format;
- direct PQ public key;
- committed/registered payout key;
- mining pool payout model;
- reward maturity;
- key rotation and recovery.

Не разрешать production mining reward на адрес, который wallet не может обнаружить/расходовать PQ-safe способом.

**Gate:** один реальный Qaspa mining reward проходит весь путь до PQ spend без legacy fallback.

## 61. Подробная миграция Stealth и privacy

### 61.1. Capability inventory

Для каждой функции пометить:
- implemented;
- tested;
- E2E verified;
- PQ-safe?;
- privacy property;
- limitations.

Не использовать слово «private» как единственную характеристику. Указать, что именно скрывается и от кого.

### 61.2. Sender/receiver data flow

Пройти:
1. recipient key generation;
2. public address encoding;
3. ephemeral sender key;
4. ECDH;
5. shared secret derivation;
6. view tag;
7. one-time output;
8. wallet scan;
9. spend key derivation;
10. transaction signing;
11. recovery/import.

Проверить domain separation и отсутствие повторного использования ephemeral secrets. Проверить malformed point/key handling.

### 61.3. Quantum threat

Если stealth discovery использует secp256k1 ECDH, не заявлять quantum resistance. Если spend использует Schnorr, такой spend не удовлетворяет обязательной PQ spend policy.

Для MVP:
- либо отключить stealth spend/outputs на PQ protected funds;
- либо иметь отдельно специфицированный PQ-safe construction, прошедший independent cryptographic review.

Не смешивать receiver privacy feature с spend authorization security.

### 61.4. Privacy leakage tests

Проверить:
- публичные address reuse;
- view tag collisions;
- timing correlation;
- change output patterns;
- logs/metrics;
- RPC/indexer metadata;
- explorer address lookup;
- wallet scan cache;
- backup metadata.

Не добавлять в explorer/indexer функции, раскрывающие stealth recipient identity без scan key. Не логировать ephemeral secrets, scan keys и derived spend keys.

**Gate:** заявленные privacy properties подтверждены тестами и threat model; unsafe path недоступен в PQ protected MVP.

## 62. Подробная миграция UTXO, mempool и pruning

### 62.1. UTXO invariants

Для каждого output:
- создаётся один раз;
- имеет canonical outpoint;
- сохраняет amount/script/version/DAA/coinbase metadata;
- расходуется не более одного раза;
- удаляется из spendable set при принятом spend;
- корректно восстанавливается при reorg;
- одинаково интерпретируется после restart.

### 62.2. Mempool invariants

Проверить:
- coinbase cannot enter mempool;
- invalid PQ signature rejected before relay;
- double spend rejected;
- conflicting tx policy deterministic;
- fee/mass bounds;
- resource limits;
- dependency handling;
- eviction and replacement rules;
- reorg reinsertion;
- restart behavior, если mempool persistence exists.

### 62.3. Pruning/UTXO commitment

Сравнить upstream pruning changes по:
- proof input/output;
- UTXO commitment format;
- multiset/hash algorithm;
- proof verification order;
- trusted/untrusted data;
- pruning point;
- historical state availability.

Не переносить только proof verifier без связанных changes в producer/consumer и stored state. Для каждого pruning vector иметь valid and tampered variants.

### 62.4. State consistency

После одинакового блока на нескольких узлах сравнить:
- UTXO count;
- total supply;
- per-outpoint data;
- commitment/hash;
- pruning metadata;
- accepted/rejected transactions.

Сумма UTXO должна согласовываться с emission/burn rules; не использовать только количество записей как проверку.

**Gate:** UTXO/commitment одинаковы, double spend невозможен, pruning proof tampering отклоняется.

## 63. Подробная миграция IBD и protocol v11/chunked sync

### 63.1. Protocol negotiation

Зафиксировать:
- supported protocol versions;
- minimum version;
- chunk support capability;
- request/response IDs;
- maximum chunk size;
- total object bounds;
- timeout/retry policy;
- compatibility behavior.

Не считать backward compatibility доказанной только потому, что upstream пишет о v10/v11 compatibility. Проверить фактические Qaspa network identifiers и message semantics.

### 63.2. Chunk lifecycle

Проверить:
1. request;
2. peer authorization/selection;
3. response metadata;
4. chunk boundaries;
5. checksum/hash;
6. validation;
7. persistence;
8. acknowledgment/progress;
9. retry;
10. cancellation;
11. resume after restart.

Частично полученные данные не должны попадать в consensus state до полной проверки и атомарного commit.

### 63.3. Adversarial sync

- missing chunk;
- duplicate chunk;
- out-of-order chunk;
- corrupted chunk;
- oversized metadata;
- peer disconnect;
- conflicting peer responses;
- disk full;
- process kill;
- stale sync token;
- malicious trusted-data response.

### 63.4. Performance

Измерить:
- initial sync duration;
- throughput;
- peak memory;
- disk write amplification;
- CPU validation;
- retry rate;
- peer bandwidth;
- resume time.

**Gate:** fresh sync and interrupted/resumed sync дают идентичный validated state на независимых узлах.

## 64. Подробная миграция RPC, wallet API и service contracts

### 64.1. API inventory

Для каждого RPC/wRPC/gRPC method:
- method name;
- request type;
- response type;
- required/optional fields;
- error semantics;
- pagination;
- network identity;
- auth/permissions;
- version availability;
- callers.

### 64.2. Contract migration

1. Сохранить current Qaspa API snapshot.
2. Сравнить upstream API changes.
3. Определить additive vs breaking.
4. Обновить server implementation.
5. Обновить Rust client.
6. Обновить CLI/wallet.
7. Обновить WASM bindings.
8. Обновить services/indexers.
9. Добавить contract tests.
10. Удалять старый API только при explicit versioning/deprecation policy.

### 64.3. Service compatibility

Для каждого восстановленного сервиса:
- build;
- config validation;
- node endpoint;
- network identity;
- address prefix;
- block/transaction IDs;
- pagination;
- websocket reconnect;
- reindex/resync;
- failure handling.

Не проводить массовый refactor service repos в core sync. Исправлять только контрактные несовместимости.

**Gate:** каждый MVP consumer обращается к правильной Qaspa сети и обрабатывает новые API responses.

## 65. Подробная миграция Stratum Bridge и mining integration

### 65.1. Job lifecycle

Проверить:
- new job;
- job update;
- clean jobs;
- extranonce allocation;
- target/difficulty;
- share submission;
- stale share;
- duplicate share;
- invalid nonce;
- block candidate;
- block submission;
- accepted/rejected result.

### 65.2. Resource/security behavior

Проверить:
- client count;
- per-client memory;
- idle timeout;
- read/write timeout;
- malformed JSON;
- oversized line/frame;
- reconnect flood;
- metrics label cardinality;
- close/half-close;
- file/path handling;
- logging of secrets and credentials.

### 65.3. Network and payout safety

- Bridge must bind to explicit Qaspa node endpoint.
- Payout address must parse as Qaspa address.
- Wrong-network prefix rejected.
- Coinbase script size checked before job publication.
- Reward destination must be spendable under Qaspa PQ policy.
- Node and bridge must agree on template, target and block validity.

### 65.4. Hardware qualification report

Сохранить:
- hardware/client model;
- firmware;
- bridge commit;
- node commit;
- network/genesis hash;
- job protocol;
- share acceptance;
- block acceptance;
- payout script;
- reward maturity;
- PQ spend tx ID;
- second-node confirmation.

**Gate:** подтверждён не только Stratum handshake, но и реальный принятый блок с последующим безопасным расходованием награды.

## 66. Финальная migration execution checklist

### Before first integration commit
- [ ] Fresh Qaspa/upstream refs fetched.
- [ ] Recovery bundles created and restored.
- [ ] All branches/PRs/worktrees/stashes inventoried.
- [ ] Baseline test results saved.
- [ ] Full commit/file inventory generated.
- [ ] All Qaspa-only changes mapped.
- [ ] Consensus/PQ files have named reviewers.

### Before consensus integration
- [ ] Network identity decision documented.
- [ ] Genesis and params diff understood.
- [ ] Activation map complete.
- [ ] Consensus corpus generated.
- [ ] Transaction/script formats mapped.
- [ ] PQ coinbase design decision prepared.

### Before wallet/mining integration
- [ ] UTXO/mempool semantics stable.
- [ ] Mass/fee vectors pass.
- [ ] Serialization stable.
- [ ] RPC contracts updated.
- [ ] PQ signer routing fail-closed.
- [ ] Bridge uses Qaspa network explicitly.

### Before final Draft PR is marked ready
- [ ] All 12 migration gates pass.
- [ ] Full CI required checks pass.
- [ ] No queued/skipped required checks.
- [ ] Multi-node monetary E2E passes.
- [ ] Independent consensus/PQ review complete.
- [ ] 30 plan review passes are not substituted for implementation review.
- [ ] All unresolved decisions and limitations are explicit.
- [ ] Mainnet launch is not implied by sync completion.

## 67. Последний принцип практической реализации

Каждая фаза должна заканчиваться не количеством перенесённых строк, а проверяемым состоянием:

- понятен исходный код;
- понятна цель upstream изменения;
- сохранены необходимые Qaspa свойства;
- известны последствия для downstream consumers;
- тесты доказывают требуемое поведение;
- recovery path существует;
- следующий этап может начинаться без скрытого долга.

Если upstream реализация лучше и полностью совместима — использовать её. Если Qaspa содержит уникальное необходимое поведение — сохранить и адаптировать. Если изменение меняет consensus или PQ trust model — не принимать автоматически. Если функция не нужна MVP — явно отложить, не создавая её альтернативную реализацию.

Так достигается полная синхронизация без механического переноса всего подряд и без переписывания проекта ради самого процесса миграции.


## 68. Десять adversarial проходов по исполнимым runbooks (52–67)

Эти проходы проверяют, что расширенная инструкция действительно применима инженером и не предлагает опасные или лишние операции.

1. **Recovery safety:** проверено, что bundle создаётся до destructive operations, отдельно восстанавливается и не смешивается с secrets/ignored user data. Уточнено, что `git status`, stash, worktree, submodule и ignored source inventory проверяются до integration.
2. **Git history correctness:** merge-base может быть множественным; commit ancestry и merge parents сохраняются; локальный diff нужен вместо ограниченного GitHub preview.
3. **Workspace reproducibility:** toolchain, lockfile, features и targets фиксируются; unrelated dependency refresh не требуется.
4. **Network identity:** добавлена отдельная миграция consumers, enum/Borsh/WASM risk и negative cross-network tests; нельзя ограничиваться одним enum edit.
5. **Consensus freeze:** genesis не генерируется до решений по PQ payout, economics и network identity; параметры всех сетей сравниваются, а не только mainnet.
6. **PQ spend correctness:** script/output, sighash, opcode cost, cache identity, signer routing, coinbase и UTXO lifecycle связаны в одном проверяемом денежном пути.
7. **State/data rollback:** database migration отделена от consensus activation; после activation rollback бинарника может вызвать split, поэтому нужна upgrade policy.
8. **IBD and P2P adversarial behavior:** chunk ordering, partial writes, retry, malformed sizes, decompression and peer disconnect включены в тестовый план.
9. **Mining reality check:** Stratum handshake не считается mining success; требуется принятый блок, Qaspa coinbase, maturity и PQ spend.
10. **Scope economy:** runbooks используют стандартные Git/Cargo/test tools, один decision ledger, одну integration campaign и не требуют нового migration framework или отдельного PR на каждую фазу.

### Исправления и итог

- Уточнено, что команды — шаблоны, а не слепо исполняемый скрипт для любого checkout.
- Добавлены manifest/recovery verification steps.
- Добавлена проверка всех branches, worktrees, stashes, submodules и ignored sources.
- Добавлена migration ledger schema и status lifecycle.
- Добавлен порядок логических commits с разрешением объединять их для reviewability.
- Добавлен playbook conflict resolution до/во время/после ручного разрешения.
- Network identity, genesis, ML-DSA, stealth, UTXO, IBD, RPC/services и Stratum получили отдельные пошаговые runbooks.
- Добавлены concrete gates перед первым integration commit, consensus integration, wallet/mining integration и ready-for-review.
- Никаких runtime changes и consensus policy changes не внесено.



# Часть IV. Детальная операционная карта реализации, контроль переходов и проверка готовности

## 69. Общая модель состояний миграции

Миграция должна иметь конечный автомат состояний, но не отдельный orchestration service. Состояния фиксируются в PR description и коротком migration ledger.

| State | Смысл | Допустимые действия | Запрещённый переход |
|---|---|---|---|
| S0 Baseline unknown | исходники ещё не зафиксированы | только чтение, recovery, inventory | merge/integration |
| S1 Baseline protected | refs и recovery подтверждены | аудит, тесты baseline | destructive history operations |
| S2 Inventory complete | commits/files классифицированы | выбрать integration method | принимать неизвестный diff |
| S3 Integration prepared | disposable merge/patch strategy проверена | начать изменения по фазам | менять master |
| S4 Infrastructure integrated | workspace/deps/common contracts согласованы | P2P и независимые subsystem work | принимать consensus изменения без gate |
| S5 Network layer qualified | P2P/protocol проверены | DAG/consensus integration | public testnet с несовместимыми узлами |
| S6 Consensus qualified | DAG/DAA/UTXO core доказаны | tx/mempool/mass integration | включать неизвестные activation rules |
| S7 Monetary path qualified | tx/script/PQ/mass/coinbase согласованы | wallet/mining/service E2E | считать mainnet-ready без reward spend |
| S8 Full integration qualified | IBD/storage/RPC/mining/services E2E | независимый review | merge при открытых critical findings |
| S9 Merge-ready | required checks PASS, independent review APPROVED | owner approval и merge по protection rules | обход branch protection |
| S10 Post-merge verified | main HEAD и post-merge checks подтверждены | release qualification | объявлять mainnet launch без отдельного release gate |

Состояние Sx присваивается только по evidence. Нельзя повышать state по проценту LOC, числу закрытых задач или факту успешной сборки.

### 69.1. Transition record

Для каждого перехода сохранять:
- previous state;
- target state;
- integration SHA;
- checks/evidence links;
- unresolved findings;
- reviewer;
- date;
- decision.

## 70. Планировщик миграции: work packages и их зависимости

Каждый work package имеет владельца, входы, результат, тесты и критерии выхода. Один package не должен дублировать соседний.

| WP | Work package | Prerequisites | Output | Gate |
|---|---|---|---|---|
| WP-00 | Protect baseline | none | refs, bundles, manifest | restore verified |
| WP-01 | Full source inventory | WP-00 | commit/file/overlap ledger | 100% changes classified |
| WP-02 | Workspace/dependencies | WP-01 | buildable integrated workspace | build + metadata |
| WP-03 | Network identity | WP-01, WP-02 | explicit Qaspa network contract | cross-network tests |
| WP-04 | P2P/protocol | WP-02, WP-03 | bounded transport | malformed/resource tests |
| WP-05 | Consensus DAG/DAA | WP-02, WP-03 | deterministic DAG core | differential corpus |
| WP-06 | Transaction/scripts | WP-05 | agreed transaction/script contract | script/tx vectors |
| WP-07 | UTXO/mempool | WP-05, WP-06 | correct spend/state lifecycle | double-spend/reorg tests |
| WP-08 | Mass/fees | WP-06, WP-07 | PQ-aware mass and fee rules | golden mass vectors |
| WP-09 | Pruning/storage/IBD | WP-04, WP-05, WP-07 | recoverable sync/storage | fresh/resume/restart |
| WP-10 | Wallet/RPC/SDK | WP-03, WP-06, WP-08, WP-09 | compatible clients | receive/send/restore |
| WP-11 | Mining/bridge | WP-03, WP-06, WP-07, WP-08 | working miner path | accepted block + payout |
| WP-12 | Services | WP-03, WP-09, WP-10 | compatible restored services | service E2E |
| WP-13 | Full network qualification | WP-04..WP-12 | full testnet evidence | all critical gates |
| WP-14 | Independent review/release candidate | WP-13 | merge-ready evidence | APPROVED + checks |

Parallelizable:
- WP-01 audit can run with baseline test investigation after WP-00.
- WP-03 network identity analysis can run with WP-02 dependency work.
- WP-11 bridge review can start before consensus implementation, but final hardware test waits for WP-07/08.
- WP-10 wallet call graph audit can start during WP-05, but final spend E2E waits for WP-08/09.
- WP-12 service inventory can start early, but contract integration waits for RPC/IBD decisions.

## 71. Standard work package template

Every implementation work package must contain exactly the information needed to review and verify it:

### 71.1. Input
- source Qaspa SHA;
- source upstream SHA(s);
- paths/commits included;
- dependency package(s);
- baseline test status.

### 71.2. Change
- intended upstream behavior;
- Qaspa behavior that must remain;
- exact files/API/contracts affected;
- decision type;
- explicit non-changes.

### 71.3. Risk
- consensus impact;
- funds/security impact;
- PQ/privacy impact;
- wire/storage/API impact;
- performance/resource impact.

### 71.4. Verification
- targeted test command;
- expected result;
- differential fixture;
- fuzz/benchmark where relevant;
- downstream consumers tested;
- evidence link.

### 71.5. Exit
- code committed;
- no unexplained diff;
- targeted tests PASS;
- required independent review complete;
- ledger updated;
- next dependency unlocked.

Do not create separate ADRs for trivial changes. Use this template in PR/commit notes or the ledger for meaningful changes.

## 72. Build and test command catalogue

Exact crate names and feature flags must be verified against the current workspace and workflows. Commands below are standard starting points, not guaranteed exact for every checkout.

### 72.1. Repository integrity
```bash
git status --short --branch
git diff --check
git diff --name-status <BASE>...HEAD
git diff --stat <BASE>...HEAD
git grep -n -E '^(<<<<<<<|=======|>>>>>>>)' -- ':!*.lock'
```

Expected:
- clean tree after commits;
- no whitespace errors;
- no unresolved conflict markers;
- diff paths match the approved ledger.

### 72.2. Cargo metadata and lockfile
```bash
cargo metadata --locked --format-version 1 > /tmp/qaspa-metadata.json
cargo tree --locked -e normal
cargo tree --locked -d
```

Expected:
- metadata resolves with committed lockfile;
- duplicate dependencies are understood, not automatically eliminated;
- unexpected dependency source/version changes are explained.

### 72.3. Workspace checks
```bash
cargo check --workspace --locked
cargo test --workspace --locked
cargo clippy --workspace --all-targets --locked -- -D warnings
```

Run only if these are supported by current workspace features and existing CI conventions. If upstream CI uses narrower package groups, preserve the canonical CI command set rather than introducing an expensive duplicate.

### 72.4. Targeted crate checks

Examples, after verifying package names:
```bash
cargo test -p kaspa-consensus-core --locked
cargo test -p kaspa-txscript --locked
cargo test -p kaspa-mldsa --locked
cargo test -p kaspa-stealth --locked
cargo test -p kaspa-wallet-core --locked
cargo test -p kaspa-bridge --locked
```

If package names differ, use `cargo metadata` to identify exact names. Do not silently skip a suite because the sample package name is wrong.

### 72.5. Cross-target checks

Use the exact supported target list from CI. Typical checks:
```bash
rustup target list --installed
cargo check --target wasm32-unknown-unknown --locked
```

Do not assume WASM support for native-only crypto/FFI modules. Use existing feature gates and CI jobs.

### 72.6. Test evidence capture

For each command record:
- exact command;
- exit code;
- start/end time;
- commit SHA;
- OS/architecture;
- toolchain;
- test counts;
- log/artifact link.

A copied terminal excerpt without command/SHA is not sufficient evidence for a gate.

## 73. Phase-by-phase exact exit criteria

### 73.1. WP-00 baseline exit
- Both repos cloned from canonical remotes.
- Baseline SHAs recorded.
- Recovery bundles verified and restored.
- PRs/branches/worktrees/stashes inspected.
- No source-only ignored files left unaccounted.
- Baseline build/test failures recorded.

### 73.2. WP-01 inventory exit
- Full commit graph generated.
- All upstream commits classified.
- All Qaspa-only commits classified.
- Full file changes generated locally.
- Renames/deletions/binaries/submodules reviewed.
- Same-path overlaps reviewed semantically.
- New upstream-only paths assigned decisions.
- Qaspa-only paths assigned preservation/replacement decisions.

### 73.3. WP-02 workspace exit
- All required crates present.
- Cargo.lock consistent.
- MSRV/toolchain decision explicit.
- Native/WASM/FFI target matrix known.
- No unexpected dependency replacement.
- Baseline-supported targets build.

### 73.4. WP-03 network identity exit
- Canonical Qaspa network identity decision documented.
- Address prefixes round-trip.
- Network serialization round-trip.
- CLI/RPC/WASM/wallet/services consume same identity.
- Wrong-network negative tests pass.
- Genesis remains intentionally Qaspa-specific.

### 73.5. WP-04 P2P exit
- Message bounds validated before expensive allocation.
- Decompression bounds enforced.
- Peer lifecycle resource limits enforced.
- Protocol negotiation tested.
- Malformed/oversized messages rejected.
- Valid Qaspa blocks/transactions relay.

### 73.6. WP-05 consensus exit
- DAA/GHOSTDAG deterministic corpus passes.
- Genesis and params are explicitly Qaspa.
- Activation table reviewed.
- Pruning/virtual state invariants reviewed.
- No unexplained state divergence.
- Arithmetic boundaries covered.

### 73.7. WP-06 transaction/script exit
- Serialization and transaction IDs validated.
- Script version/opcode mapping documented.
- Signature hash and domain separation validated.
- ML-DSA valid/invalid/wrong-level vectors pass.
- Legacy path cannot spend PQ-protected output.
- Resource limits cover real payload sizes.

### 73.8. WP-07 UTXO/mempool exit
- Coinbase rejected from mempool.
- Double-spend and duplicate inputs rejected.
- UTXO lifecycle deterministic.
- Reorg restores/removes entries correctly.
- Invalid PQ spends rejected before acceptance/relay.
- Node state equality passes.

### 73.9. WP-08 mass/fees exit
- Formula and parameters reconciled.
- Real ML-DSA signed tx corpus measured.
- Storage mass and compute mass covered.
- Fee estimate and consensus admission agree.
- Max-size boundary and resource tests pass.

### 73.10. WP-09 storage/IBD exit
- Fresh sync passes.
- Interrupted/resumed sync passes.
- Chunk corruption/reordering rejected.
- Pruning proof valid/tampered cases pass.
- Restart and recovery pass.
- UTXO/commitment equality across nodes.

### 73.11. WP-10 wallet/RPC exit
- Qaspa network selected explicitly.
- Address derivation and parsing pass.
- PQ signer routing is fail-closed.
- Fee/mass matches consensus.
- Receive/send/restore passes.
- RPC/SDK/services use current contract.

### 73.12. WP-11 mining exit
- Bridge connects to explicit Qaspa network.
- ASIC job/share flow passes.
- Block submission accepted.
- Qaspa coinbase reward is correct.
- Maturity enforced.
- Reward can be discovered and spent through PQ path.

### 73.13. WP-12 services exit
- Restored services still build.
- Indexer catches up from clean node.
- API/socket reconnect works.
- Address/network formats match Qaspa.
- No cross-network mixing.
- No secret/stealth scan key leakage.

### 73.14. WP-13 full network exit
- Multi-node testnet stable.
- All nodes agree on consensus state.
- Monetary and mining flows pass.
- Restart/IBD/pruning passes.
- Load/resource tests pass.
- All P0/P1 findings closed or explicitly accepted by owner if non-blocking.

### 73.15. WP-14 final exit
- Independent review APPROVED.
- Required checks PASS.
- No queued/skipped required checks.
- Draft is marked ready only after gates.
- Branch protection satisfied.
- Owner approves merge.
- Post-merge main verification passes.

## 74. Migration test case format

Use a consistent case format so tests can be mapped to requirements:

```text
Test ID:
Requirement:
Source Qaspa SHA:
Upstream commit(s):
Test fixture:
Setup:
Action:
Expected result:
Observed result:
Evidence/log:
Consensus-sensitive: yes/no
Funds-sensitive: yes/no
PQ-sensitive: yes/no
Regression owner:
```

A test case should prove one primary property. Avoid giant tests that perform ten unrelated assertions and provide no useful failure localization.

## 75. Required negative test scenarios

### 75.1. Network identity
- Wrong network address supplied to wallet.
- Kaspa peer connects to Qaspa seed endpoint.
- Wrong genesis hash peer.
- RPC reports different network from consensus params.
- WASM serializes enum to a different network than Rust.
- Wallet DB reopened under different network config.

Expected: explicit rejection or isolated network context; never silent aliasing.

### 75.2. PQ authorization
- PQ UTXO spent with Schnorr.
- PQ UTXO spent with missing signature.
- Wrong ML-DSA level.
- Truncated signature/key.
- Modified sighash field.
- Signature reused for another input/transaction.
- Legacy wallet signer selected for PQ output.
- PQ script interpreted as unknown legacy script and accepted.

Expected: deterministic rejection.

### 75.3. Resource limits
- Oversized message before allocation.
- Huge collection count with tiny payload.
- Decompression bomb.
- Excessive parents.
- Huge signature script.
- Excessive parallel ML-DSA verifications.
- Mempool flood with invalid expensive transactions.
- Prometheus high-cardinality labels.

Expected: bounded CPU/memory and clean rejection/backpressure.

### 75.4. State integrity
- Duplicate outpoint.
- Double-spend in same block.
- Reorg after mempool admission.
- Interrupted DB write.
- Interrupted IBD chunk.
- Pruning proof tampered.
- Restart after partial migration.
- Reindex from raw validated data.

Expected: no accepted invalid state and deterministic recovery.

## 76. Observability and diagnostics requirements

Migration must preserve enough diagnostics to debug network integration without leaking secrets.

Required operational metrics/logs:
- node version and source SHA;
- network ID and genesis hash;
- peer protocol version;
- peer disconnect/reject reason category;
- IBD phase/progress;
- block validation failure category;
- pruning proof status;
- UTXO state/commitment diagnostics;
- mempool rejection category;
- transaction mass and fee;
- ML-DSA verification result category (not key/signature bytes);
- bridge connection/share/job status;
- storage recovery/migration status.

Never log:
- private keys;
- ML-DSA secret key bytes;
- stealth scan keys;
- ECDH shared secrets;
- wallet seed;
- raw authorization tokens;
- sensitive user metadata.

Metrics labels must be bounded. Do not label metrics by arbitrary peer address, transaction ID, wallet address or untrusted string if that creates unbounded cardinality.

## 77. Security review of arithmetic and resource accounting

For every arithmetic change from upstream, classify the operation:
- money amount;
- subsidy/reward;
- fee;
- mass;
- difficulty/target;
- timestamp/DAA;
- count/length;
- allocation size;
- storage index.

For each operation:
1. Determine valid input range.
2. Determine maximum reachable value.
3. Identify integer type and conversion path.
4. Check overflow/underflow.
5. Check division and rounding.
6. Check signed/unsigned conversion.
7. Check whether saturation is consensus-correct.
8. Add boundary vectors.
9. Fuzz malformed external inputs.
10. Compare result across supported architectures.

For resource accounting:
- validate lengths before allocating;
- use checked conversions for external lengths;
- enforce per-peer and global caps;
- avoid unbounded queues;
- avoid unbounded metric labels;
- ensure cancellation releases resources;
- ensure errors close/recycle resources correctly.

Do not treat a Clippy lint change as proof that all arithmetic is safe. Review the actual critical paths.

## 78. Change ownership and parallel integration rules

To prevent agents from overwriting each other's work, define ownership by subsystem and file set.

| Area | Primary editor | Independent checker |
|---|---|---|
| Workspace/dependencies | Integrator | Build auditor |
| Network identity | Network implementer | Consensus/API auditor |
| P2P | Network implementer | Security auditor |
| DAG/DAA | Consensus implementer | Independent consensus reviewer |
| Script/ML-DSA | PQ implementer | PQ reviewer |
| UTXO/mempool/mass | Consensus implementer | Funds/security reviewer |
| Storage/IBD | Sync implementer | Data integrity reviewer |
| Wallet/RPC | Wallet implementer | PQ + API reviewer |
| Mining/bridge | Mining implementer | Hardware/E2E reviewer |
| Services | Service adapter owner | Integration reviewer |

Rules:
- A primary editor owns the active patch for a file set.
- Other agents submit findings/patch suggestions, not simultaneous writes.
- Integrator rebases/merges completed subsystem commits.
- If two areas need the same file, agree an interface/change boundary first.
- No agent approves its own critical consensus/PQ change as the only reviewer.
- No automatic reviewer assignment.

## 79. Definition of migration completion versus release completion

These are distinct:

### Migration complete
- upstream technical base synchronized;
- Qaspa-specific features preserved/adapted;
- all relevant changes classified;
- tests and differential checks pass;
- no unexplained consensus divergence;
- implementation PR merged under branch protection;
- post-merge checks pass.

### Mainnet release ready
In addition to migration complete:
- genesis/network identity frozen;
- economics/emission/reward reviewed;
- PQ spending path independently audited;
- coinbase payout can be safely spent;
- hashpower/51% risk addressed;
- ASIC/pool qualification complete;
- release builds reproducible;
- upgrade and incident procedures ready;
- independent security review findings closed;
- owner explicitly approves launch.

A green sync PR is not a mainnet launch approval.

## 80. Итоговый практический принцип

Полная миграция должна быть воспроизводимой и проверяемой. Любой инженер должен иметь возможность по документу понять:
- какой исходный код используется;
- почему переносится конкретное upstream изменение;
- какие Qaspa изменения затрагиваются;
- какие контракты должны остаться неизменными;
- какой тест доказывает сохранение поведения;
- как восстановиться при ошибке;
- почему следующий этап безопасно начинать.

План не требует переносить каждый upstream feature в MVP. Он требует учесть каждый upstream change, сохранить каждое необходимое Qaspa изменение и иметь доказательства корректности выбранного решения.


## 81. Реальная CI-карта текущего Qaspa baseline

Этот раздел основан на чтении workflow files в Qaspa master `d32b0316`. Workflow может измениться независимо от этого документа; перед каждым integration milestone перечитывать актуальные YAML и run logs.

### 81.1. Основной Rust CI

Workflow: `.github/workflows/ci.yaml`.

Сейчас:
- запускается на push и pull_request;
- исключает из path filters `services/**` и только `docs/monorepo.md`;
- поэтому изменение `docs/plans/RUSTY_KASPA_FULL_SYNC_PLAN.md` не исключается этим filter и может запускать широкий Rust CI;
- включает cargo check workspace/tests/benches;
- собирает workspace с `devnet-prealloc`;
- запускает `cargo nextest run --workspace`;
- запускает doc tests;
- запускает отдельные no-asm tests для kaspa-hashes;
- генерирует cargo docs;
- запускает clippy и fmt;
- имеет no_std/WASM checks и связанные jobs.

Команды, фактически указанные в workflow:
```bash
cargo check --tests --workspace --benches
cargo build --features devnet-prealloc --workspace --all --tests --benches
cargo nextest run --workspace
cargo test --doc --workspace
cargo nextest run -p kaspa-hashes --features=no-asm --benches
cargo test --doc -p kaspa-hashes --features=no-asm
cargo doc --no-deps --workspace
cargo fmt --all -- --check
cargo clippy --workspace --tests --benches --examples -- -D warnings
```

Для migration implementation это базовый широкий CI, но он не заменяет отдельные multi-node, monetary, ASIC или PQ security scenarios.

### 81.2. ML-DSA workflow

Workflow: `.github/workflows/mldsa-tests.yml`.

Триггеры:
- изменения `crypto/mldsa/**`;
- `crypto/txscript/**`;
- `crypto/addresses/**`;
- `testing/integration/**`;
- `tests/**`;
- test Docker files;
- сам workflow;
- schedule/manual dispatch.

Текущие explicit commands:
```bash
cargo test -p kaspa-mldsa --release
cargo test -p kaspa-wallet-keys --release
cargo test -p kaspa-txscript --release --test integration_mldsa -- --ignored --nocapture
cargo test -p kaspa-testing-integration airgap_mldsa -- --nocapture
cargo fuzz run wallet_mldsa_delegation --fuzz-dir wallet/core/fuzz -- -max_total_time=600
cargo fuzz run wallet_mldsa_master_state --fuzz-dir wallet/core/fuzz -- -max_total_time=300
```

Fuzz jobs запускаются только schedule или workflow_dispatch. При обычном PR они могут быть skipped — это не PASS fuzz evidence.

**Важное обнаруженное ограничение:** job с названием `ML-DSA E2E Tests (Docker)` в текущем YAML строит Docker test image с cache-only output, но в просмотренном workflow нет запуска контейнера или команды, исполняющей внутри него полноценный monetary E2E. Поэтому один только успешный результат этого job нельзя считать доказательством Docker E2E. Настоящие E2E команды/runner должны быть найдены и проверены отдельно либо добавлены в рамках implementation PR, если такого runner нет.

Также `integration_mldsa` помечен как ignored и запускается явным `--ignored`; случайный запуск стандартного `cargo test` может его пропустить. В migration checklist нужно проверять, что именно этот ignored suite действительно исполнился.

### 81.3. Services workflows

Текущие workflow:
- `.github/workflows/services-api.yml`;
- `.github/workflows/services-explorer.yml`;
- `.github/workflows/services-faucet.yml`;
- `.github/workflows/services-pool.yml`;
- `.github/workflows/services-python.yml`.

Например, explorer workflow выполняет `npm ci`, `npm test`, `npm run typecheck`, `npm run build` в `services/explorer`.

Pool workflow сейчас помечен как manual development checks и запускается через workflow_dispatch; он выполняет WASM SDK build, DB generation, service build и unit subset. Он не является автоматическим PR gate, пока workflow не вызывается/не настроен отдельно.

**Следствие:** если core sync меняет RPC/WASM contracts, сервисы могут не провериться автоматически, если файлы `services/**` не менялись. В implementation PR необходимо явно запускать соответствующие service workflows или добавить небольшие contract tests в core CI. Не считать отсутствие service check доказательством совместимости.

### 81.4. CI coverage gap register

| Gap | Почему важно | План закрытия |
|---|---|---|
| Docker E2E job только build image | image build не проверяет runtime payment flow | добавить фактический container test execution или отдельный multi-node E2E job |
| Ignored ML-DSA integration suite | обычный cargo test может пропустить критический тест | проверять explicit job/command и test count |
| Fuzz только nightly/manual | PR не доказывает fuzz coverage | запускать targeted fuzz smoke при критических parser/crypto changes; длительный fuzz отдельно |
| Services path filters | core RPC changes могут не запускать service workflows | явный dispatch/contract test для затронутых consumers |
| Pool workflow manual-only | pool build/test может не запуститься на core PR | запускать при изменении bridge/RPC/WASM contract |
| Docs-only PR запускает Rust CI | дорогой CI не проверяет полноту текста напрямую | не считать Rust CI markdown review; сохранить как repo check, а структуру документа проверять отдельно |

Не требуется переписывать CI в рамках документационного PR. Эти gaps нужно учесть в implementation scope и закрыть минимально необходимыми workflow/test changes.

## 82. План проверки самого migration plan как документа

Поскольку текущий PR содержит только Markdown, его качество проверяется отдельно от Rust runtime CI.

Перед переводом PR из Draft:
- [ ] Markdown structure and heading numbering are valid.
- [ ] Fenced code blocks are balanced.
- [ ] Tables render correctly.
- [ ] All commands are marked as verified commands or templates.
- [ ] Every source-grounded claim has a path/commit reference.
- [ ] Historical SHAs are labelled as snapshots.
- [ ] No claim says implementation has passed before it exists.
- [ ] CI limitations are documented.
- [ ] PR diff contains only the intended plan.
- [ ] Independent reviewer confirms scope is complete and not over-engineered.

Если в репозитории есть markdown linter/docs checker, использовать его. Если нет, не добавлять отдельный framework только ради одного файла. Достаточно существующего markdown tooling или простых structural checks.

## 83. Финальный review CI и migration evidence

Перед merge implementation PR составить один concise evidence index:

| Claim | Required evidence |
|---|---|
| Upstream synchronized | commit/file inventory + merge ancestry |
| Qaspa changes preserved | Qaspa-only mapping + regression tests |
| Network identity independent | genesis/prefix/NetworkId tests |
| Consensus correct | differential vectors + multi-node state equality |
| PQ enforced | ML-DSA integration + negative downgrade tests |
| Stealth behavior preserved | wallet scanning/spending tests and limitations |
| Mass/fees correct | golden vectors + real signed transaction tests |
| IBD/storage correct | fresh sync + interrupted resume + restart |
| Mining works | ASIC/share/block/reward evidence |
| Reward spend works | mature coinbase -> PQ spend -> peer confirmation |
| Services compatible | API/explorer/indexer/socket/pool workflow evidence |
| Security fixes included | mapping from upstream fix to test/evidence |
| No regression | baseline vs integration results |
| Review complete | independent APPROVED and resolved findings |

Каждая строка должна иметь ссылку на commit/check/log/artifact. Нельзя ссылаться на один общий зелёный workflow как доказательство всех свойств.

## 84. Результат дополнительного CI-focused review

Дополнительная проверка текущих workflow выявила и документировала:
- основной CI фактически запускает широкий Rust workspace suite на этом documentation path;
- ML-DSA workflow содержит explicit ignored integration test command;
- ML-DSA fuzz targets не являются обычным PR gate;
- Docker-labelled ML-DSA job на текущем YAML строит image, но не исполняет контейнерный E2E;
- service workflows имеют отдельные path filters, а pool workflow manual-only;
- поэтому будущая implementation campaign должна явно закрыть эти gaps, не считая пропущенные workflow PASS.

Это конкретное улучшение плана: он теперь описывает не только желаемые тесты, но и реальные ограничения существующей CI-системы.


## 85. Десять проверок CI-focused дополнения

1. **Workflow source accuracy:** все описанные commands сверены с текущими YAML на Qaspa master; при смене workflow перечитать их.
2. **Trigger semantics:** различены push, pull_request, paths filters, schedule и workflow_dispatch.
3. **Core coverage:** зафиксированы реальные cargo check/build/nextest/doc/clippy/fmt targets, без утверждения, что они покрывают multi-node money flow.
4. **Ignored tests:** отдельно отмечено явное `--ignored`, чтобы критический ML-DSA integration test не считался запущенным по умолчанию.
5. **Docker job semantics:** название E2E не принято за доказательство; проверено, что YAML выполняет build/cache шаги, но не показывает запуск контейнерного сценария.
6. **Fuzz scheduling:** nightly/manual fuzz не засчитывается как PR PASS.
7. **Services coverage:** учтены отдельные service path filters и отсутствие гарантированного запуска service workflows при изменениях только core/RPC.
8. **Pool workflow:** manual-only workflow не считается автоматическим gate.
9. **Documentation scope:** не предлагается перестраивать весь CI в documentation PR; gaps закрываются только там, где implementation реально затрагивает contract.
10. **Evidence mapping:** каждый claim должен ссылаться на свой workflow/test/log, а не на один общий зелёный status.

### Результат

Добавлена CI-карта, точные текущие команды, реальные trigger semantics и gap register. Это предотвращает ложное утверждение, что существующие workflows уже проверяют все требуемые миграционные E2E.


# Часть V. Обязательная интеграция аудита MVP #16 и уточнение точного MVP-пути

## 86. Новый authoritative input: Qaspa MVP security/launch audit

В ходе финального cross-check обнаружен открытый PR #16:
- [PR #16 — Qaspa MVP, post-quantum security and launch audit](https://github.com/qaspa-org/qaspa/pull/16)
- Source branch HEAD: `59f4851e066d933de2f131a1276c40648914c95a`
- Audit document: `docs/audits/2026-12-04-mvp-security-and-launch-audit.md`
- Document size: 671 lines at that audit revision.
- PR #16 is documentation-only and is not yet merged at the time of this plan review.

Этот аудит содержит более точный source-level анализ wallet, mining, stealth, genesis, network identity, ignored local repos, test gaps и upstream divergence. Он должен считаться **обязательным входным техническим evidence** для будущей sync implementation.

Не копировать его выводы как вечные факты: baseline PR #16 использует старый core SHA `e671e737` до восстановления сервисов PR #17. Перед реализацией перепроверить каждый claim на текущем master `d32b0316` и обновить ссылки. Но не игнорировать его findings только потому, что audit PR ещё не merged.

### 86.1. Согласование PR #16 и PR #18

- PR #16 остаётся whole-system MVP/security audit.
- PR #18 остаётся upstream synchronization migration plan.
- Не объединять оба документа в один гигантский audit/implementation PR.
- В PR #18 сохранять ссылки на #16 и переносить только те findings, которые меняют sync order, migration safety или MVP acceptance.
- Если PR #16 получает исправления, сверить их перед finalizing #18.
- PR #17 уже merged и восстановил services; его источники и provenance должны оставаться частью baseline.

## 87. Исправление понимания upstream/Qaspa commit delta

Предыдущий документ указывал 172 upstream commits after common ancestor. Дополнительная проверка compare endpoints подтвердила:
- upstream compare: 172 commits, 300 files returned (API response cap);
- Qaspa compare: 197 commits, 300 files returned (API response cap);
- Qaspa compare includes its own fork commits and merge ancestry; 197 is **not** 197 unique Qaspa feature commits and not a count of files needing manual port;
- compare API returns a capped file list; the full diff must be generated locally.
- Qaspa HEAD now also includes the PR #17 service restoration checkpoint and provenance-preserving history bundles.

**Implementation rule:** do not derive "Qaspa-only commit count" by subtracting 172 from 197. The two compare histories contain merge commits and different ancestry. Use local Git graph and per-commit parent analysis to compute:
1. upstream commits reachable from upstream HEAD but not Qaspa;
2. Qaspa commits reachable from Qaspa HEAD but not upstream;
3. common commits;
4. merge commits and their parents;
5. file-level changes and semantic overlaps.

Record separate counts for unique commits, merge commits, changed paths and logical changesets. The previous 36 overlapping paths is only a sample-level observation from a capped diff and must not be treated as a complete overlap count.

## 88. Exact MVP product boundary derived from audit

For the first mainnet candidate, the plan must not silently grow into a complete privacy coin, public pool, Flutter wallet and analytics explorer.

### Required first-launch product
1. Independent Qaspa network identity and genesis.
2. One consensus-enforced PQ spend format.
3. One usable native CLI wallet path for create/restore/receive/balance/send/fee/backup.
4. PQ-safe mining reward output and spendable coinbase maturity flow.
5. Existing Stratum Bridge qualified against Qaspa, preferably solo mining first.
6. Minimal read-only explorer/status surface, only if launch needs it; do not claim it exists until verified.
7. Reproducible release binaries and public genesis/network manifest.
8. Private multi-node monetary E2E with actual blocks and spends.
9. Operational security and explicit initial hashpower risk acceptance.

### Explicitly defer unless owner changes scope
- Flutter UI and its unfinished native/WASM bridge sites.
- Full pooled share accounting/payouts unless local pool source is recovered and qualified.
- Stealth outputs/spending in first PQ-protected mainnet, unless a PQ-safe construction is independently reviewed.
- Sender anonymity and confidential amounts.
- ML-DSA master delegation/rotation if not necessary for the simple spend path.
- Rich explorer analytics, stealth indexing and address tracing.
- Token/NFT/covenant product features.
- New PoW algorithm or merge-mining implementation unless kHeavyHash risk is rejected.

This is a product boundary, not a reason to discard the code. Deferred Qaspa changes remain preserved in source history and are not silently deleted.

## 89. P0-01 — Independent Qaspa network identity: exact work breakdown

### Current evidence from audit
The audit at old baseline found:
- `MAINNET_PARAMS.net = NetworkId::new(NetworkType::Mainnet)`;
- `MAINNET_PARAMS.genesis = GENESIS`;
- inherited Kaspa mainnet DNS seeds;
- `NetworkType` has Mainnet/Testnet/Devnet/Simnet only;
- conversion maps Mainnet to inherited Kaspa address prefix;
- default RPC/P2P ports are inherited.
The expanded sync plan independently re-read `params.rs`, `genesis.rs` and `network.rs` at Qaspa master `d32b0316` and confirmed the same structural concern.

### Required implementation tasks
**NI-01 inventory**
- Search all uses of `NetworkType`, `NetworkId`, `Prefix`, `NetworkId::new`, `with_suffix`, `TryFrom<Prefix>`, `FromStr`, `iter()`, port defaults and network display.
- Search Rust, generated protobuf, Borsh/Serde, WASM/TypeScript, CLI, wallet, bridge, testnet, services, explorer and deployment configs.
- Build a consumer matrix with exact paths and owner.

**NI-02 representation decision**
Compare explicit Qaspa NetworkType variant against a separate chain ID/NetworkId representation. Evaluate Borsh enum discriminants, protobuf values, WASM bindings, address prefixes, persisted wallet metadata, RPC compatibility and external SDK support.
Do not implement until a chosen representation has a complete migration map.

**NI-03 canonical constants**
Define one canonical Qaspa identity module/config containing:
- network type/ID/magic;
- address prefix and checksum rules;
- P2P/RPC/JSON-RPC ports;
- DNS seeds;
- data directory namespace;
- genesis hash;
- supported protocol versions;
- default node endpoints.

Avoid duplicate hard-coded values in bridge, wallet and services. Consumers should derive from the canonical config or receive explicit config.

**NI-04 migrate consumers**
Update:
- consensus parameter mapping;
- address parser/encoder;
- CLI network selector and defaults;
- RPC/wRPC/gRPC network reporting;
- WASM enums and TypeScript exports;
- wallet metadata and restore validation;
- bridge node/payout validation;
- testnet tooling;
- restored services and explorer config;
- release manifest.

**NI-05 negative tests**
- Qaspa address accepted by Qaspa parser.
- Kaspa address rejected by Qaspa-specific parser, unless explicitly supported as a non-spend display format.
- Qaspa address rejected by Kaspa parser.
- Wrong genesis peer rejected.
- Wrong network ID peer rejected.
- Wallet restore with mismatched network rejected.
- Bridge cannot submit payout to wrong network.
- CLI with omitted network uses an explicit Qaspa default only in Qaspa build; generic upstream binaries retain safe explicit network behavior.

**NI-06 acceptance**
Every component reports the same Qaspa identity. No silent Kaspa fallback. Network serialization round-trips and enum discriminants are stable.

## 90. P0-02 — Genesis and parameters: exact freeze workflow

### Parameter inventory
Generate a machine-readable table from the current `Params` struct and all network presets. For every field record old Qaspa, upstream, proposed Qaspa, consensus-sensitive flag, source and test.

Include:
- genesis;
- DNS seeds;
- NetworkId;
- target limits;
- timestamp tolerance;
- median-time window;
- difficulty window;
- min difficulty window;
- coinbase payload limits;
- max tx inputs/outputs;
- max signature script;
- max script public key;
- mass coefficients;
- max block mass;
- storage mass;
- deflationary phase score;
- base subsidy;
- blockrate;
- max block level;
- pruning proof parameter;
- all activation flags;
- coinbase maturity and any other reward/UTXO parameters in current source.

### Genesis decision dependencies
Do not generate final mainnet genesis before:
1. Network identity is frozen.
2. ML-DSA parameter set and spend format are frozen.
3. PQ coinbase payout format is validated.
4. Emission/subsidy and maturity rules are frozen.
5. DAA/blockrate and initial target rules are reviewed.
6. Genesis payload and initial UTXO design are approved.

### Deterministic genesis procedure
- Generate genesis with a version-pinned tool.
- Independently recompute transaction merkle root, UTXO commitment and block hash.
- Verify target/bits/nonce.
- Add exact vectors to tests.
- Verify all supported node builds report the same genesis.
- Verify CLI, wallet, RPC, bridge and services report the same hash and identity.
- Store manifest and tool/source SHAs.
- Do not change after public launch without a separate migration/launch decision.

## 91. P0-03 — PQ coinbase payout: resolve the 150-byte / 1,316-byte contradiction

### Source-grounded issue
The Qaspa ML-DSA-44 pay-to-public-key script is approximately 1,316 bytes in the existing mass test. Current `coinbase_payload_script_public_key_max_len` is 150 bytes in the inspected mainnet/testnet/devnet parameter presets. A direct ML-DSA public key script therefore cannot be assumed to fit the current miner script field.

The ignored Rust test `crypto/txscript/tests/mldsa_transactions_e2e.rs` statically appears to attempt mining directly to a PubKeyMLDSA address via `generate_blocks`. Its funding path reaches coinbase payload serialization, which enforces the 150-byte limit. The test may return early if `target/release/kaspad` is missing, and the propagation test can print a success-like message without asserting every peer sees the transaction. This is a static source finding pending runtime reproduction, not a reported executed failure.

### Design candidates to evaluate
1. **Direct expanded coinbase script:** simplest semantics but requires changes to coinbase size, payload, mass, wire limits, miner compatibility and DoS accounting. Likely undesirable without strong evidence.
2. **Compact script-hash/commitment payout:** coinbase contains short commitment; later spend reveals/validates a script containing ML-DSA public key. Must prove the commitment binds the exact ML-DSA parameter set and spend authority.
3. **Registered/anchored PQ authority:** a short output points to an authenticated registered master/descriptor. Must prove registration, rotation, revocation, recovery, replay/domain separation and deterministic consensus state. Existing ML-DSA master account is a delegation/metadata account; do not assume it already implements a spendable compact coinbase output.

### Mandatory design review
For each candidate document:
- byte format;
- hash/commitment domain;
- script version/opcode;
- spend authorization;
- parameter set binding;
- key rotation/revocation;
- lost-key recovery;
- coinbase maturity;
- UTXO storage;
- transaction mass and fees;
- validation CPU;
- P2P size;
- miner template/Stratum compatibility;
- old/new wallet backup compatibility;
- consensus activation implications.

### Implementation sequence
1. Write the smallest formal format specification.
2. Implement independent encode/decode tests.
3. Implement script verification and invalid cases.
4. Add consensus validation vectors.
5. Add wallet key derivation and signing.
6. Add coinbase construction.
7. Add actual node mining test.
8. Verify UTXO discovery after maturity.
9. Spend with ML-DSA.
10. Relay to two independent nodes and confirm.
11. Restart node/wallet and repeat spend.
12. Only then freeze genesis payout format.

**Gate:** actual Qaspa coinbase reward is received and spent through the CLI PQ path. A synthetic faucet or manually inserted UTXO does not satisfy this gate.

## 92. P0-04 — CLI PQ wallet: exact integration tasks

### Existing CLI reuse
Reuse inherited `kaspa_cli`, `wallet/native` and `wallet/core`. Do not create a new wallet UI or rewrite wallet lifecycle.

### Current audit findings
- Standard wallet wizard creates BIP32 mnemonic/account.
- Import help documents BIP32 mnemonic import.
- `account create` defaults to BIP32.
- ML-DSA master account is an anchor/delegation account, not demonstrated as a normal spendable ML-DSA account.
- Generic signer derives 32-byte secp256k1 keys and calls Schnorr `sign_with_multiple_v2`.
- Existing wallet mass estimator uses a fixed Schnorr-sized `SIGNATURE_SIZE = 1 + 64 + 1`.
- Dust and standard input size logic assumes a conventional ~148-byte P2PK input.
- Therefore a PQ signer alone will not make CLI send work; fee/mass/coin selection can still under-estimate and produce rejected transactions.

### Required code-path mapping
Trace exact current call graph:
- CLI command parser -> wallet command handler;
- wallet/account selection;
- account variant;
- address receive derivation;
- UTXO scanner and binding;
- transaction generator;
- input script classification;
- sighash/domain separation;
- signer dispatch;
- signature script encoding;
- mass estimation;
- fee/dust/change calculation;
- RPC broadcast;
- mempool validation;
- confirmation;
- backup/restore.

### Required implementation tasks
**WAL-01** Explicit PQ account type for the chosen ML-DSA parameter set; do not overload master/delegation account semantics.
**WAL-02** PQ key derivation, encrypted storage, backup/export/import and restore.
**WAL-03** Qaspa prefix/network-bound receive address.
**WAL-04** UTXO discovery for the exact PQ output format.
**WAL-05** Input script-aware signer dispatch: PQ output -> ML-DSA only; legacy output -> legacy only where policy allows; unknown output -> fail closed.
**WAL-06** Actual signed-size estimator, including pushdata framing, hash type and selected parameter set.
**WAL-07** PQ-aware compute/storage mass, fee, dust and change selection.
**WAL-08** Multi-input and change-output construction.
**WAL-09** CLI commands/help for create, restore, address, balance, receive, send, estimate, backup and recovery.
**WAL-10** Explicit warning/rejection if selected account is BIP32 while user expects PQ protection.
**WAL-11** Ensure no CLI command silently chooses legacy signer for a PQ UTXO.
**WAL-12** Clean-profile restore and second spend.

### Acceptance
- Create new PQ wallet.
- Back up.
- Receive actual mature PQ coinbase.
- Query balance and UTXO.
- Estimate fee before signing.
- Sign ML-DSA.
- Actual mass is within estimator bounds and fee accepted.
- Broadcast/confirm.
- Restore to clean profile.
- Derive same address and spend remaining output.
- Attempt legacy signer and verify hard rejection.

## 93. P0-05 — Disable unsafe stealth paths for first PQ mainnet

### Why
Current stealth account/output discovery uses secp256k1 ECDH and stealth spend signer uses Schnorr. This is not compatible with a promise that every spendable mainnet UTXO is PQ-protected.

### Minimal MVP decision
- Keep source/history/tests.
- Disable stealth address generation and stealth send/spend for mainnet PQ mode.
- Ensure consensus cannot accept stealth/Schnorr output as a way around the PQ policy if all spendable funds must be PQ protected.
- Make CLI report explicit unsupported status instead of silently falling back.
- Keep dev/test experiments isolated and clearly labelled.

### Re-enable conditions
A separately specified PQ-safe stealth protocol must have:
- formal threat model;
- PQ-safe recipient discovery/key agreement;
- ML-DSA spend authorization;
- domain separation and replay protection;
- size/mass/scan performance benchmarks;
- wallet backup/restore;
- independent cryptographic review;
- consensus tests and multi-node E2E.

Do not implement this in the upstream sync MVP.

## 94. P0-06 — Replace false-positive E2E with actual monetary assertions

### Existing test gap
The audit reports `tests/network_e2e.sh` is a process/RPC smoke test:
- does not mine and verify a real payment;
- block propagation sections are TODO;
- final PASS checks process alive and log grep;
- no strict UTXO/balance/txid assertion.

The ignored Rust ML-DSA E2E:
- may return successfully if release kaspad binary is absent;
- direct coinbase-to-MLDSA path conflicts with 150-byte miner script limit;
- propagation can pass without every peer receiving transaction;
- uses custom helper wallet rather than actual CLI create/restore/send path.

### Required replacement tests
Separate tests by property:
1. **Node smoke:** process and RPC available; label smoke only.
2. **Consensus E2E:** actual block mined/accepted and same hash/state on peers.
3. **PQ funding E2E:** actual coinbase payout to the chosen PQ output.
4. **PQ spend E2E:** mature UTXO -> CLI ML-DSA spend -> mempool -> block -> recipient UTXO.
5. **Peer propagation:** assert exact txid and state on every required peer; timeout fails.
6. **Wallet recovery:** restore backup to clean profile and spend again.
7. **Negative security E2E:** Schnorr fallback, invalid key/level, malformed signature, wrong network, double spend and fee underestimation all fail.
8. **Restart E2E:** kill/restart one node after persistence and prove state equality.

### Test implementation rules
- Missing node binary is a hard failure for an E2E job, never a successful early return.
- Do not mark critical E2E `#[ignore]` unless a dedicated CI workflow explicitly runs it.
- If `#[ignore]` is needed for local runtime, CI command must use `--ignored` and assert nonzero test count.
- No print-only assertions.
- No “still in mempool” fallback that converts failed peer propagation into pass.
- Verify accepted block hash, txid, outpoint, value, script version and final wallet balance.
- Test must use the actual release candidate binaries and actual CLI wallet path.

## 95. P0-07 — ML-DSA test and fuzz qualification

The previous audit records a historical ML-DSA workflow failure in `wallet_mldsa_master_state` on 2026-06-10; logs were no longer retrievable (410). Treat this as an unresolved historical finding until reproduced or explained.

Required:
1. Run `cargo test -p kaspa-mldsa --release`.
2. Run `cargo test -p kaspa-wallet-keys --release`.
3. Run explicit ignored txscript ML-DSA integration test and assert test count.
4. Run airgap/delegation integration test if that feature remains in MVP.
5. Run wallet fuzz targets `wallet_mldsa_delegation` and `wallet_mldsa_master_state`.
6. Reproduce prior fuzz failure if corpus/input exists.
7. Minimize crash input and add regression fixture.
8. Verify ML-DSA known-answer vectors for selected parameter set.
9. Fuzz malformed public keys, signatures, lengths, scripts and serialization.
10. Run cross-platform deterministic verification vectors.

If master/delegation is deferred from MVP, its code remains preserved but its feature-specific release gate can be deferred; basic PQ key/sign/verify and spend path remain mandatory.

## 96. P0-08 — kHeavyHash security decision and launch boundary

The existing audit establishes a real trade-off:
- retaining kHeavyHash is the direct path to compatibility with existing Kaspa ASIC/Stratum;
- a new chain with low initial hashrate may be vulnerable to external hashpower concentration/51% attack;
- fair launch, reward ramp, IP caps and multiple VPS do not solve this;
- merge-mining is not a mitigation until protocol, pools and independent hashrate are actually integrated.

Required before mainnet:
1. Measure private testnet honest hashrate and distribution.
2. Estimate rental/redirected hashpower available for the same algorithm.
3. Estimate attack cost over relevant windows and compare to expected economic value at risk.
4. Document confirmation policy and exposure limits.
5. Determine whether at least one independent mining operator/pool is committed.
6. Decide whether solo ASIC bridge is enough for first launch.
7. If risk is unacceptable, delay mainnet or select a separately designed PoW/merge-mining strategy; do not pretend code hardening solves hashpower risk.

This is an explicit owner go/no-go decision, not a code merge detail.

## 97. P1 — Recover ignored local pool/explorer work before recreating it

PR #16 confirms root `.gitignore` excludes `repos/` and lists intended local repos:
- `repos/qaspa-explorer-ng`;
- `repos/qaspa-db-filler`;
- `repos/qaspa-socket-server`;
- `repos/qaspa-rest-api`;
- `repos/qaspa-pool`.

Makefile/Compose references the pool source for Dockerfile, SQL init, app and E2E commands. Therefore earlier statement that no pool implementation exists publicly must be distinguished from whether local source exists. The repo tree cannot inspect ignored local data.

### Recovery runbook
1. Inspect original development project directory and ignored `repos/`.
2. Inventory each directory, Git remote, branch, commit, dirty status, untracked files, stash and worktrees.
3. Copy/backup each repository before changing it.
4. Create verified Git bundles for each recovered repo.
5. Check license and provenance before moving sources into tracked monorepo.
6. Compare with PR #17 restored services; avoid duplicate copies.
7. Run each project's existing tests and E2E as found.
8. Only after recovery audit decide whether to reuse, port or defer.
9. Never recreate a repo over an existing local directory or discard untracked changes.

If the original development workstation is inaccessible to the agent, continue all independent core/upstream work and prepare a precise recovery request; do not declare that local source never existed.

### Pool-specific qualification
If pool is included:
- share difficulty vs network target;
- share accounting and duplicate/stale handling;
- worker identity;
- vardiff;
- crash/restart idempotency;
- durable accounting;
- payout batching and thresholds;
- fees and reward reconciliation;
- SQL migrations;
- Redis/Postgres secret handling;
- admin/auth/rate limits;
- metrics cardinality;
- miner compatibility;
- actual Qaspa coinbase and PQ withdrawal.

If not recovered/qualified, first MVP is solo bridge only; do not promise pooled proportional payouts.

### Explorer-specific qualification
If explorer is included:
- start minimal read-only blocks/transactions/network status;
- no stealth scan key or stealth recipient history;
- review GPL-3.0 obligations of any reused DB filler source;
- avoid large indexer if RPC suffices for first release;
- test reorg/resync and chain identity;
- don't claim existing implementation until exact source and deployment are verified.

## 98. P1 — Operational security from devnet to mainnet

The audit identifies testnet-only configurations that must not enter production:
- Compose transaction generator has a hard-coded private key;
- controller mounts Docker socket and runs privileged/root-like;
- devnet flags `--devnet`, `--enable-unsynced-mining`, `--nodnsseed` can mask mainnet bootstrap behavior;
- pool config includes default development password `pool_secret`.

Required:
1. Search repository, restored services and deployment manifests for private keys, mnemonics, passwords, API tokens and default credentials.
2. Classify each occurrence: public test fixture, ephemeral test secret, or real secret.
3. Remove hard-coded test private key; generate ephemeral disposable test keys at runtime.
4. Ensure no test key is reused outside isolated testnet.
5. Keep Docker socket controller local-only; do not deploy to public seed nodes.
6. Bind RPC/admin endpoints to private network or authenticated proxy.
7. Separate public P2P from private RPC/metrics/admin.
8. Remove default passwords and require generated secrets for pool if included.
9. Ensure metrics labels bounded and sensitive data redacted.
10. Validate production configs do not contain devnet/unsynced mining/nodnsseed flags.
11. Run secret scanning on complete release tree and container images.
12. Record firewall/port policy and operational owner.

## 99. P1 — Stratum Bridge and test miner separation

Retain the upstream-derived Stratum Bridge as the candidate ASIC adapter. Do not treat `testnet/miner_agent/src/stratum.rs` as a production miner.

Audit findings to preserve:
- test miner difficulty-to-target helper contains an explicit comment that its formula is not production standard;
- configured THREADS is not used in that Stratum mining loop;
- line-oriented JSON-RPC client does not prove full Stratum compatibility;
- bridge is a separate component and is documented beta;
- bridge support for ASIC dialects is upstream capability, not a Qaspa hardware qualification.

Required implementation:
1. Pin a bridge commit and record upstream security delta.
2. Port relevant arithmetic/Stratum buffer/metrics fixes.
3. Add Qaspa network ID and address prefix support.
4. Verify exact block template and target semantics.
5. Test subscribe/authorize/notify/submit, extranonce, reconnect, stale jobs, duplicate shares and invalid shares.
6. Connect at least one real ASIC or production miner client.
7. Mine actual Qaspa block and verify accepted hash.
8. Validate coinbase PQ payout and subsequent spend.
9. Keep pool accounting separate.
10. Remove test miner endpoint from any production-facing docs/config.

## 100. Upstream critical changeset register: first concrete review batch

The following upstream commits were identified from the actual compare history and selected patch inspection. This is the first mandatory review batch, not a substitute for the complete 172-commit inventory.

| Upstream SHA | Change | Initial action | Qaspa impact to inspect |
|---|---|---|---|
| `2a47b2496b93160e91a064ad0cb1a9f40c8b12f2` | Arithmetic safety policy and lint | ADAPT | Consensus, bridge, target/mass arithmetic, checked conversions |
| `eb0a856d4e1ef9d884c5997bc43408091f5a5632` | Explicit coinbase rejection from mempool | PORT/ADAPT | Verify no equivalent guard; preserve Qaspa coinbase/reward semantics |
| `f2f87ff69af66403c35d56ad1492bb99bb6db3e2` | Split headers into 20 MiB IBD chunks | REVIEW/ADAPT | Qaspa PQ block/message bounds and protocol negotiation |
| `bb738ee0d789344234666e4497864a2086f0f4a2` | Mempool spent-outpoint index cleanup | REVIEW/PORT | Confirm stale bookkeeping and spend/reorg behavior |
| `7de0d4ac4013b2081f3c3c924109a8f2e7824432` | Bridge dashboard under load and bounded metrics cardinality | PORT/ADAPT | Preserve Qaspa dashboard/payout config |
| `3cef6adaf2c79cfa34704070a49fe10d712b5729` | Bound Stratum input buffer against remote memory exhaustion | P0 PORT/ADAPT | Qaspa bridge exact code and input framing |
| `f94053a097981276318663949be83fe9d32933de` | P2P version bump and Toccata IBD guard | REVIEW | Separate generic P2P safety from Toccata activation |
| `4e8f3135828d9c77146469424ba5a0801ea626e3` | Unknown script version handling | REVIEW/P0 | Critical script consensus semantics; preserve PQ version rules |
| `44ffdd25b86950b44540ffd5fef0d825dbf08586` | Consensus DB metadata version bump | REVIEW/ADAPT | DB migration and rollback/version guard |
| `2ea8e9d171ef614c20568c8730993656d24818f2` | Low-I/O RocksDB preset | SKIP-MVP unless benchmark | Memory budget and storage workload |

### 100.1. Arithmetic safety changeset details

The selected patch includes:
- enabling `clippy::arithmetic_side_effects` warning at workspace level;
- replacing unchecked subtraction in bridge extranonce sizing with `checked_sub`;
- converting CLI/peer limits to checked i32 conversions and checked subtraction for file descriptor budget;
- safer timestamp delta handling;
- checked division in difficulty-to-target alternatives;
- explicit local allowances only with documented range invariants.

Qaspa should port the actual correctness fixes and arithmetic review, not blindly copy all lint suppressions. Every allowance needs a local proof/range test. Audit money, subsidy, fee, mass, target, DAA, time, lengths, counters and resource-budget arithmetic.

### 100.2. Coinbase mempool change

Upstream commit adds explicit rejection for coinbase transactions entering mempool. Qaspa must:
- inspect current mempool admission path;
- verify no equivalent check is already enforced at a lower layer;
- add a direct regression test;
- ensure coinbase remains valid only in block context;
- ensure Qaspa coinbase payout changes do not bypass this invariant.

### 100.3. Chunked IBD change

20 MiB chunking is a transport/flow change, not permission to increase total object limits. Verify:
- chunk sequence/order;
- total length;
- validation before persistence;
- retries/duplicates;
- interruption/resume;
- protocol negotiation;
- compatibility with Qaspa PQ-heavy transaction/block payloads.

### 100.4. Unknown script version change

Unknown script version semantics are consensus-critical. Do not assume “accept unknown version” is universally correct for Qaspa. Review the exact upstream behavior, historical activation and Qaspa script version allocation. Add tests for:
- known standard;
- known Qaspa PQ;
- reserved future version;
- malformed version;
- disabled feature;
- version mismatch across nodes.

Unknown-version behavior must not create a route for bypassing mandatory PQ validation.

### 100.5. Database version change

Upstream metadata version bump may be a no-op migration in upstream context, but Qaspa DB version may differ. Compare current schema version and all Qaspa-specific tables/indexes. Do not set the version number to upstream value without validating the actual migration path.

## 101. Exact owner decisions to prepare — do not ask abstractly

Before final protocol freeze, prepare concise decision briefs for:
1. ML-DSA-44 vs ML-DSA-65: measured size, verify throughput, category tradeoff, wallet support, genesis impact.
2. PQ output/coinbase: direct script vs compact commitment/anchor; security and resource analysis.
3. Network identity: explicit NetworkType vs separate chain ID; all serialization/API consumers.
4. kHeavyHash: quantitative hashrate/attack cost, solo bridge or pool, acceptable exposure.
5. Stealth: disable for PQ MVP (recommended) vs separate PQ-safe protocol project.
6. Pool: recovered local code and operator evidence vs solo-only launch.
7. Explorer: recovered local code/license vs minimal read-only RPC client.

Each brief must include:
- current source evidence;
- alternatives;
- exact files and consensus/API impact;
- tests/benchmarks;
- recommendation;
- residual risk;
- whether it blocks genesis, MVP E2E or only a deferred feature.

The owner should receive actionable choices, not be asked to invent the architecture without evidence.

## 102. Final MVP migration critical path

The true critical path is now:

1. Protect/recover all source history and ignored local work.
2. Complete the exact 172-upstream / 197-Qaspa compare inventory locally; classify ancestry correctly.
3. Port critical upstream security/correctness fixes in an isolated branch.
4. Decide and implement unique Qaspa NetworkType/NetworkId/prefix.
5. Freeze Qaspa genesis and network params only after PQ payout design.
6. Resolve compact PQ coinbase output and ML-DSA parameter set.
7. Implement actual PQ CLI account/signer/fee/mass/backup/restore path.
8. Disable Schnorr stealth spend for PQ MVP.
9. Qualify P2P, UTXO/mempool, IBD/storage and multi-node consensus.
10. Qualify Stratum Bridge with real ASIC/client and accepted Qaspa block.
11. Mine actual PQ reward, wait maturity, spend with CLI, confirm on multiple nodes, restore and spend again.
12. Run security/fuzz/benchmark and operational security checks.
13. Recovered services/pool/explorer are included only if their source and contracts are verified; otherwise defer honestly.
14. Independent consensus/PQ review, CI PASS, owner decisions and mainnet go/no-go.

This critical path supersedes any earlier impression that “upstream merge + build + basic PQ test” is enough.

## 103. Confidence statement

The plan can become precise enough to execute when the following artifacts exist:
- full local commit/file/parent inventory;
- completed upstream/Qaspa decision ledger;
- network identity decision brief and consumer graph;
- selected ML-DSA parameter and PQ output format;
- coinbase payout specification;
- wallet signer/mass call-graph map;
- executable no-skip monetary E2E;
- exact bridge/ASIC qualification;
- recovered local repo inventory or explicit defer decisions;
- test evidence and independent reviews.

Until those artifacts are produced, the plan is detailed and source-grounded but cannot honestly claim certainty about every code change. The implementation campaign must produce these artifacts as its first gates, not treat them as assumptions.

