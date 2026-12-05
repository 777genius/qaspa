# Решения для реализации и запуска Qaspa

Эти briefs уточняют §112–113 полного плана: рекомендуемый путь, альтернативы,
входные данные и момент согласования. **Рекомендация не является утверждённым
решением владельца.** Аудит исходников выполнен; будущие измерения, runtime gates
и параметры публичной сети этим документом не утверждаются.

Refs и evidence — в [VALIDATION](./VALIDATION.md); работы — в
[IMPLEMENTATION](./IMPLEMENTATION.md); маршрут каждого upstream SHA — в
[implementation-map.tsv](./implementation-map.tsv). Условие относится к своему
пакету. Исполнитель продолжает независимые работы.

## 1. Что исполнитель решает самостоятельно

В пределах выбранного пакета: расположение тестов, внутренние типы, разбиение
коммитов, локальные исправления, fixture harness и совместимые зависимости по
ledger. Текущий публичный контракт, экономика, форматы ключей и PQ-инварианты
сохраняются, пока явно не согласовано изменение. Для исправления подтверждённой
ошибки, прототипа в отдельном checkout или написания тестов новый product gate
не нужен. Не создавай owner approval для каждого crate и технического рефакторинга.

**Начало реализации, заморозка контракта, merge, активация и публичный запуск —
разные этапы.** Можно готовить baseline fixtures и кандидатов до финального выбора.
Будущий успешный E2E — условие приёмки, а не условие начала написания его кода.
Измеряемые ресурсные пределы выбираются по заявленному профилю нагрузки; изменение
обещаний пользователю, форматов или сетевых правил относится к решениям ниже.

## 2. Предлагаемый MVP и полный upgrade

Рекомендация для первого проверяемого MVP: собственная identity Qaspa, реальный
PQ reward/spend через CLI, solo Stratum, сохранённые master/delegation интерфейсы,
минимальные read-only сервисы при включении в scope. Toccata/covenants/SeqCommit/SMT
и ZK — отдельный согласованный этап активации; pool, Flutter и текущий stealth —
отдельная квалификация.

Это **предложение границы первого выпуска**, а не исключение работ из полной
синхронизации. Если владелец выбирает Toccata или дополнительные продукты сразу,
включи их связанные пакеты и приёмку до выпуска. Код и история отложенных
Qaspa-функций сохраняются; отключённая функция не объявляется готовой.

| ID | Рекомендуемый путь | Когда нужен выбор |
|---|---|---|
| DEC-01 | Явная Qaspa identity и immutable chain ID | До serialized identity freeze; genesis после DEC-02/03 |
| DEC-02 | Измерить 44 и 65; предпочесть 65 при выполнении бюджета | До key/witness/fee/output freeze |
| DEC-03 | Компактный output, связанный с PQ script/suite | До account/coinbase/output и genesis freeze |
| DEC-04 | Legacy consensus для первого MVP, Toccata отдельным этапом | До интеграции и активации новых consensus rules |
| DEC-05 | Сохранить stealth source; не заявлять нынешний класс PQ-safe | До public wallet policy и выпуска |
| DEC-06 | Solo Stratum сначала | До принятия scope pool/faucet/UI и их deployment |
| DEC-07 | Сохранить текущий PoW во время sync | До public launch; не до обычных тестов |
| DEC-08 | Минимальный read-only explorer при включении в MVP | До API/index freeze и deployment сервисов |
| DEC-09 | Controlled multinode testnet + наблюдение по критериям | До зачёта сетевой квалификации |
| DEC-10 | Evidence, независимый review и решение о выпуске | После технической приёмки, перед release/activation |

Статус всех строк здесь: **PROPOSED / этим документом не утверждено**. Уже
согласованное решение перенеси со ссылкой, не спрашивая повторно. Сроки, реальные
ключи, genesis hashes, DNS и результаты измерений не придумывай.

## 3. Карточки решений

### DEC-01 — Идентичность сети

**Предложение:** отдельная Qaspa identity, stable chain ID и однозначная связь
с genesis, адресными префиксами, портами, database namespace и конфигурацией.
Предпочтителен явный Qaspa network type, если все consumers обновляются вместе.
Альтернатива — совместимый overlay над `NetworkType`, с доказанным отсутствием
fallback в generic Mainnet.

**Действия:** полный enum/Serde/Borsh/protobuf/CLI/SDK/address/handshake consumer
map; схема old-config migration; оба варианта с точными полями и compatibility
vectors. Согласовать публичные значения, реализовать WP-03.IDENTITY и adapters
WP-10/12. TN10/TN12 genesis, seeders, порты и activation schedules не копировать.

**Можно сейчас:** consumer map, wrong-network fixtures и prototype serialization.
**До freeze:** identity contract; до genesis также DEC-02/03.
**Приёмка:** round trip каждого consumer, отказ wrong-chain/genesis, отдельный
DB namespace, signer network binding и однозначный upgrade конфигурации.

### DEC-02 — ML-DSA suite и бюджет

**Предложение:** измерить ML-DSA-44 и ML-DSA-65 на одинаковом корпусе; выбрать 65,
если CPU, propagation, storage и fee укладываются в согласованный бюджет. Для
выбора 44 явно записать профиль и компромисс. Два suite одновременно не включать
автоматически: это расширяет key/witness/VM/wallet ABI.

**Действия:** сохранить текущие known-answer/key/seed fixtures; собрать реально
подписанные корпуса по 1/10/100/1000 транзакций и отдельно с разным числом inputs.
Измерить key/signature/witness bytes, sign/verify p50/p95, admission, block
validation, fees/mass и propagation на указанном минимальном железе. Записать
commit, library/toolchain, настройки и сырые результаты. Пороговые бюджеты выбрать
до сравнения результатов. Проверить native/WASM/FFI и владение секретными буферами.

**Можно сейчас:** benchmark harness, corpus, compatibility tests, оба кандидата.
**До freeze:** выбранный suite, derivation/key/witness encoding и platform matrix.
**Приёмка:** воспроизводимые измерения; signer/verifier/restore согласованы;
PQ output никогда не переключается на классический signer молча.

### DEC-03 — Компактная награда и обычный PQ spend

**Предложение:** compact script-hash/commitment output с однозначной привязкой к
spend script, версии и suite. Использовать имеющиеся примитивы, если контракт
подтверждается. Прямой длинный public-key output и отдельный registry требуют
другого resource/storage/protocol анализа.

**Порядок реализации:**

1. Полная карта script versions/opcodes; согласовать реальный конфликт `0xa7`
   с KIP17 и обсуждаемые `0xc0`/`0xc4`. Не выбирать номер по одному исходнику.
2. Контракт output commitment, witness framing, signing preimage, network binding,
   canonical encoding и отказа unsupported PQ suite/witness formats. Текущая
   consensus policy для unknown script versions сохраняется до явной versioned
   activation (ledger `4e8f3135`); общий отказ неизвестных script versions не вводить.
3. Размеры из реально выбранного encoded witness. Раздельно проверить coinbase
   payload, полную scriptSig, каждый push element, стандартность, sigop/compute
   и полный transaction/block budget.
4. Node validation/admission и miner payout; обычный PQ account, signer dispatch,
   discovery, mass/fees и change construction в production wallet/CLI.
5. WP-13: настоящий block reward, maturity, spend, independent peer confirmation,
   clean restore и второй spend.

Историческое предложение `4,000` bytes для ML-DSA-44 не является универсальным
лимитом для 65. Проверять нужно и VM push-element limit, и целую scriptSig.
Текущий node verifier (`crypto/txscript/src/lib.rs`, `check_mldsa_signature`)
жёстко использует Level2 и размеры 2,420/1,312. Для Level3 из
`crypto/mldsa/src/params.rs` signature+sighash=3,310 bytes превышает существующий
2,500-byte push limit VM/ScriptBuilder; candidate reveal полной signature+key
содержит минимум 5,261 raw bytes до framing. Поэтому 65 требует отдельного
node-side WP-06.PQ_SPEND, а не одной настройки wallet suite.
Безусловное увеличение общих VM limits не заменяет class/version-aware contract.
Stealth-only mempool policy и размер scriptSig — независимые ограничения.

**Можно сейчас:** opcode registry, corpus, candidate VM/wallet и disposable devnet.
**До freeze:** DEC-01/02, output/script/account ABI, admitted classes и genesis
payout. **Приёмка:** production CLI без пропущенных шагов. Master/delegation tests
и helper signing не доказывают обычный PQ reward/spend.

### DEC-04 — Toccata и связанный upgrade

**Предложение:** generic correctness/maintenance и нужные Qaspa PQ fixes сначала;
coherent Toccata upgrade — явно названный следующий milestone. Альтернатива —
весь необходимый upgrade в первом MVP с соответствующим объёмом квалификации.
`DEFER` сохраняется в полном плане при обоих вариантах.

**Действия:** одна матрица tx/header/script versions, hashing/sighash, activation
context, mass/gas/lanes, storage schema, P2P/IBD и client codecs. Локальные slices:
WP-06.TXV1_VM, WP-08.MASS_POLICY, WP-09.SCHEMA/SEQCOMMIT_SMT, WP-04.P2P_IBD,
WP-10.E/F/G. WP-06.ZK включать только при выборе соответствующих proof systems.
Slices реализуются по общему контракту: siblings являются совместным activation
gate, а не циклическим запретом начинать писать код друг друга.

**До activation:** pre/at/post-boundary vectors, old fixtures, recovery/rebuild,
mixed-peer matrix и mempool/block согласованность всей выбранной матрицы.
Не наследовать чужую дату/DAA threshold и не удалять legacy checks вслед за
upstream cleanup до квалификации собственного перехода.

**Возврат к DEFER:** назначен upgrade milestone, выбран scope и согласован
contract его пакета. Обновить implementation status и применимость REJECT для
появившихся consumers. Это не разрешает replay всех 94 commits или merge-пакетов.

### DEC-05 — Stealth и PQ-обещания

**Предложение:** сохранить source, форматы, recovery fixtures и историю; не
включать неквалифицированный текущий stealth в обещание PQ-safe первого mainnet.
Если он нужен сразу, сначала определить discovery/spend assumptions и выполнить
независимый PQ/privacy review. Classical ECDH/Schnorr путь не становится PQ-safe
при смене названия.

**Действия:** раздельно описать creation, discovery и spending старых UTXO;
поведение старых аккаунтов и unsupported operations. Совместно с DEC-03 выбрать
допустимые mempool classes по сети/фазе. Не удалять recovery/spend для существующих
данных без миграции. Master/delegation preservation остаётся WP-10.C.

**Можно сейчас:** compatibility, recovery и lifecycle tests, точная маркировка
возможностей. **До включения:** scope и проверенная construction.
**Приёмка:** обещания совпадают с реальным signer/discovery/restore поведением.

### DEC-06 — Mining и дополнительные consumers

**Предложение:** solo Stratum + production CLI для первой денежной квалификации.
Pool/faucet и Flutter — отдельные consumers выбранного PQ контракта. Это сокращает
первый release scope, сохраняя source и дальнейшие работы.

**Действия:** WP-11.A hardening и WP-11.C payout; конкретный supported miner/ASIC
профиль. Pool: share/block/payout reconciliation и restart без двойной выплаты.
Faucet: реальная подписанная/подтверждённая транзакция. Flutter: настоящий bridge
и связь показанного backup mnemonic с созданным wallet.

**Можно сейчас:** independent fixes и consumer adapters. **До объявления
поддержки/deployment:** список продуктов/платформ и gates каждого consumer.
Mock HTTP, software miner и screenshots не заменяют live payout/hardware/restore.
Смена PoW — DEC-07, а не скрытый шаг исправления bridge.

### DEC-07 — PoW и launch risk

**Предложение для sync:** сохранить kHeavyHash и ASIC compatibility до отдельного
решения. Это граница миграции, а не утверждение достаточной защиты новой сети.

**До launch:** реальные доступные hashpower/operator данные, концентрация,
confirmation/exposure policy, независимая оценка. Владелец выбирает допустимый
риск либо отдельный проект PoW/merged mining с собственной моделью и приёмкой.
Не подменять данные одним принятым блоком или выдуманной мощностью.

**Можно сейчас:** вся обычная sync, miner compatibility и isolated network tests.
**Gate:** public launch; DEC-07 не останавливает wallet/DB fixes или audit.

### DEC-08 — Explorer и восстановленные services

**Предложение:** минимальный read-only node → indexer → DB → API/socket → browser
при включении explorer в MVP. Accepting-block grouping, pagination V2, pool UI и
другая аналитика не становятся core consensus prerequisites.

**Действия:** provenance/licensing по restoration ledger; schema/network table;
необходимые adapters из PR #20 intake; delayed startup/readiness/reorg/resync/
reconnect и корректные amount/address fields. Unknown provenance paths не
объявлять совпавшими с внешним архивом, которого нет.

**До API/index freeze:** consumers, compatibility window, rebuild contract.
**До deployment:** live service/browser evidence на integration SHA, scope и
операционные параметры. Исходники вне первого MVP сохраняются в Git.

### DEC-09 — Сетевая квалификация

**Предложение:** controlled private multinode testnet, затем public test
observation по согласованным критериям. Произвольное число дней не заменяет tests.

**Действия:** WP-13 fresh/resumed IBD, restart/reorg, monetary path, выбранные
miners/consumers, controlled recovery и resource profiles. Записать реальные
commit/tree/config, timestamps, hashes/roots, результаты и ограничения.
Для SMT сравнивать state/root/readback, а не только DAA/pruning point.

**До зачёта:** зафиксированы обязательные сценарии/профили; каждый выполнен без
необъяснённых расхождений; есть операционные инструкции. Оборудование запрашивать
конкретно для подготовленного шага; пока его нет, продолжать code/CI/review.

### DEC-10 — Review, merge и release

**Предложение:** release candidate после technical gates, независимого review и
разрешения владельца на соответствующий merge/release/activation. Не снимать
branch protection, не назначать reviewer автоматически; agent source-review
не является независимым GitHub APPROVED.

**Подготовить:** exact HEAD/base/test-merge, reproducible build, required checks,
package/evidence index, ограничения, migration/recovery runbook, release artifacts
и необходимые подписи. Владелец получает готовый результат и конкретный выбор.

Merge документации, merge implementation, публикация release, activation и
production deployment — разные действия. Разрешение одного не придумывает
разрешение остальных. CI queued/running требует штатного ожидания.

## 4. Фиксация решений и независимая работа

Запись в integration PR/его tracked decision record: `ID`, выбранный вариант,
scope/сети, точные значения contract/parameters, обоснование/evidence, ссылка на
согласование, затронутые пакеты, дата/revision. Pending рекомендацию не переносить
в approved. При смене решения сохранить предыдущую версию и оценить совместимость.

Связанные DEC-01/02/03/05 можно согласовать одной записью с выбранными вариантами.
Это не список из 94 вопросов: сначала команда готовит корпус, contract и варианты.

| Ситуация | Следующее действие |
|---|---|
| Suite не выбран | Измерить оба кандидата; independent maintenance продолжается; key ABI не замораживать |
| Toccata milestone не выбран | Baseline work, spec/fixtures и named revisit triggers; conditional slices остаются в плане |
| Нет hardware/production keys | Завершить code/tests/build/review; подготовить точный оставшийся шаг, не выдавать симуляцию за его выполнение |
| CI queued/running | Дождаться результата; продолжать независимую часть |
| Новый constraint | Проверить source, обновить карточку/evidence; не менять canon decision или scope молча |

План можно передавать, когда у каждого пакета есть source, действие, зависимости,
команды/новые assertions и приёмка. Это не требует заранее объявлять выполненными
будущие измерения, runtime gates или согласования публичной сети.
