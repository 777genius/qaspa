# Начать реализацию синхронизации Qaspa

Это единая точка входа для разработчика и его агентов. Цель — поэтапно обновить
техническую основу Qaspa относительно зафиксированного Rusty Kaspa, сохранить
собственные свойства Qaspa и подтвердить каждый пакет работающими проверками.

**Первый результат исполнителя:** сверить baseline и выполнить конкретную первую
очередь из [IMPLEMENTATION.md](./IMPLEMENTATION.md#2-первые-пять-пакетов-для-реализации).
Пакеты, source SHA, действия, зависимости, проверки и критерии приёмки уже описаны.
Используй готовый аудит; уточняй только новый delta и фактические результаты.

## 1. Что уже готово и где читать актуальное состояние

- [PR #18 — план, ledger и механизм синхронизации](https://github.com/qaspa-org/qaspa/pull/18).
  Пока PR не слит, документы и инструмент находятся в ветке
  `docs/rusty-kaspa-full-sync-plan`; используй отдельный checkout/worktree.
- [VALIDATION.md](./VALIDATION.md) — текущий результат аудита, исходные SHA,
  границы проверки и evidence пробного переноса.
- [PR #23 — завершённая ограниченная проба](https://github.com/qaspa-org/qaspa/pull/23):
  spin 0.9.9 и MASM packaging. Проверена версия
  `5042da0801103d57ec78c2809a6f781d53f27ace`; ссылки на проверки есть в VALIDATION.
  Это проверенный срез WP-02; остальные runtime-пакеты сохраняют свои gates.
- [PR #20 — Draft / PAUSED](https://github.com/qaspa-org/qaspa/pull/20):
  отдельный источник изменений Qaspa, требующий intake и разделения scope.

**Приоритет источников:** актуальные явно согласованные решения владельца и
действующие правила репозитория → текущие VALIDATION и canonical TSV →
IMPLEMENTATION/DECISIONS и производная execution map → source-verified
reconciliation и соответствующий пакет полного плана → исторические записи.
При расхождении сверяй точный baseline и исправляй описание. Проверяй живые refs
и CI в PR: старый PASS относится к указанному там SHA.

В большом плане сохранена история работы: прежние счётчики, статусы очереди и
примеры taxonomy могут относиться к более раннему состоянию. Этот документ
объясняет порядок работы; точные решения хранятся в ledger.

### Порядок чтения

| Читать | Что взять для реализации |
|---|---|
| [IMPLEMENTATION](./IMPLEMENTATION.md) | Первая очередь, все package cards, действия, зависимости и приёмка |
| [DECISIONS](./DECISIONS.md) | Рекомендуемые варианты DEC-01…10, кто решает и перед каким этапом |
| [TEST_COMMANDS](./TEST_COMMANDS.md) | 41 существующая команда с cwd и границами; будущие assertions отдельно |
| [implementation-map.tsv](./implementation-map.tsv) | Все 172 upstream SHA → пакет, точное действие, entry trigger и acceptance |
| [VALIDATION](./VALIDATION.md) | Что проверено, на каких refs и с какими ограничениями |
| [Commit ledger](./commit-review-ledger.tsv) | Решение по каждому SHA, подробное действие, evidence и условия |
| [Overlap ledger](./overlap-paths.tsv), [one-sided review](./non-overlap-source-review.tsv), [dependencies](./dependency-refresh-review.tsv) | Пересечения, взаимодействия разных путей и решения по crates |
| [Полный план §70–73](../RUSTY_KASPA_FULL_SYNC_PLAN.md#70-планировщик-миграции-work-packages-и-их-зависимости) | Граф WP-00…WP-14, шаблон пакета и критерии выхода |
| [Reconciliation §26](../RUSTY_KASPA_SYNC_RECONCILIATION.md#26-cross-package-dependency-graph-and-qaspa-feature-preservation-contract) | Связанные runtime-пакеты и сохранение Qaspa |
| [План §112–113](../RUSTY_KASPA_FULL_SYNC_PLAN.md#112-pre-implementation-decision-briefs-with-recommended-mvp-defaults) | История решений; актуальные boundaries и уточнения в DECISIONS |
| [План §122](../RUSTY_KASPA_FULL_SYNC_PLAN.md#122-first-upstream-hardening-batch--executable-order) | Первая очередь независимых hardening-пакетов H1–H4 |

## 2. Что означают PORT, ADAPT, REJECT и DEFER

Это решения о способе обработки изменения для выбранной исходной версии.
Они не являются статусами «код уже написан» или «тесты пройдены».

| Решение | Upstream-коммитов | Действие исполнителя |
|---|---:|---|
| `PORT` | 11 | Перенести выбранное применимое исправление, проверить зависимости и выполнить указанные регрессии. Сопоставить patch с текущим Qaspa перед переносом. |
| `ADAPT` | 44 | Согласовать изменение с Qaspa: выделить нужные части, сохранить его контракты и функции. В некоторых строках указано `retain/no replay` — эквивалент уже присутствует, повторять исторический merge не требуется. |
| `REJECT` | 23 | Исключить прямой перенос в текущую исходную версию по записанной причине. Сохранить решение и evidence. При изменении условий применимости пересмотреть решение явно. |
| `DEFER` | 94 | Использовать пакет и конкретный trigger из implementation-map; начать его после entry prerequisites, затем выполнить acceptance. Независимые пакеты продолжаются. |
| **Всего** | **172** | Все строки рассмотрены и классифицированы. |

`REJECT` относится к прямому переносу рассмотренного patch и не означает
удаление уже существующего кода или переписывание истории.

Отдельно рассмотрены 200 Qaspa-side коммитов. Для них также существует
`KEEP_QASPA`: сохранить собственное поведение и историю Qaspa.
Итого в текущем ledger 372 строки. Исторические «369» означали 172 upstream
и 197 Qaspa-side записей, а не 369 upstream-коммитов.

В каждой строке читай вместе `decision`, `disposition` и `tests_evidence`.
`decision` содержит каноническую категорию; `disposition` уточняет, что именно
делать с частями изменения. `review_status` описывает метод source review.
Маркер `reviewer` не заменяет независимое GitHub APPROVED.
Заголовок коммита или имя файла сами по себе не определяют решение.

### Почему REJECT не означает «не подходит квантовая устойчивость»

Причины разные; они записаны для каждого SHA. Например:

| Upstream SHA | Причина исключения прямого переноса |
|---|---|
| `889abddf7338bb00c7d795dfeb4ff41b06a1c7fd` | Genesis, порты и активация отдельной сети Kaspa TN12. Qaspa сохраняет свою идентичность сети. |
| `f643baf49ce7e35c30f22e1f29c7f10774fb1c34` | Удаляются проверки версии при Borsh-декодировании RPC. Требуются строгая обработка версий и совместимость схем. |
| `388f93bc78024d25bfd6bd0278e88be42be9e2dc` | Полезное исправление Risc0, но в выбранном Qaspa отсутствует соответствующий verifier. При будущей реализации этого пакета проверка снова обязательна. |
| `5417ed03f4732459cdd594ee0d1bb868c3838bde` | Upstream исправляет chacha20 0.10.x; в проверенном графе Qaspa такого потребителя нет. При изменении графа решение нужно пересмотреть. |
| `bd6d582f7b35bfb80ee9c1244bb0ba3a1172a759` | Числовой лимит standard transaction mass нельзя перенести без расчёта для Qaspa и ML-DSA. Здесь PQ-профиль действительно влияет на решение. |

Примеры остальных категорий: `da2a3d137a37e8cd112801d5093130351149a724` —
`PORT` исправления теста правого сдвига; `91888a4a25ddeb941124ceaa05d7357fe72fe3d5` —
`ADAPT` обновления spin 0.9.8 → 0.9.9 из packaging-коммита; `e2b77bb88a8eaa8eedefe677ed21994e3dea024d` —
`DEFER` связанного covenant/activation/hashing пакета.

`DEFER` означает рассмотренное и сознательно отложенное изменение.
Source review выполнен в объёме, указанном в `review_status` и `tests_evidence`;
готовность внедрения этим не подтверждается. При возврате к пакету проверь
записанные зависимости и условия на актуальном baseline, затем отдельно
подтверди реализацию и её проверки.
Все 94 `DEFER` маршрутизированы в execution map. Это не 94 вопроса владельцу:
несколько строк входят в один связанный upgrade. Начало prototype/tests, freeze
публичного контракта и activation имеют разные gates; они разъяснены в DECISIONS.
Количество коммитов не равно количеству задач, PR или строк будущего кода.

## 3. Проверить исходную точку

Работай с полным Git history. Перед интеграцией проверь рабочее дерево,
актуальные HEAD/base PR, доступность зафиксированных commit objects и
восстановление исходной версии по WP-00. Сохрани пользовательские незакоммиченные изменения.

| Назначение | Зафиксированный SHA |
|---|---|
| Общий предок | `3be6630fea6eccc87c906b632f3cd1ec2152907a` |
| Rusty Kaspa | `68cf8a51ff7c39a82b85d85c85eb818a51c2b6d1` |
| Qaspa runtime baseline | `66aef64f3830a4b5bdc5431bdf27c54f59c43fca` |

HEAD документационного PR — отдельная ревизия ledger. Не подставляй его вместо
Qaspa runtime baseline в приведённую команду. Если master уже изменился, сначала
сверь новый delta и явно обнови исходные refs и соответствующие записи.

Проверь, что remote `upstream` указывает на `kaspanet/rusty-kaspa`. При
отсутствующей истории получи её штатным fetch; зафиксированные SHA сохраняются
даже после получения более нового upstream. Подготовка refs описана в
[инструкции инструмента](../../../scripts/upstream-sync/README.md#example).

Из корня checkout с актуальными документами и инструментом:

~~~bash
python3 scripts/upstream-sync/refresh_inventory.py \
  --base 3be6630fea6eccc87c906b632f3cd1ec2152907a \
  --upstream 68cf8a51ff7c39a82b85d85c85eb818a51c2b6d1 \
  --qaspa 66aef64f3830a4b5bdc5431bdf27c54f59c43fca \
  --ledger docs/plans/sync-inventory/commit-review-ledger.tsv \
  --overlap-ledger docs/plans/sync-inventory/overlap-paths.tsv \
  --non-overlap-ledger docs/plans/sync-inventory/non-overlap-source-review.tsv \
  --dependency-review docs/plans/sync-inventory/dependency-refresh-review.tsv \
  --out-dir ../qaspa-sync-inventory \
  --check \
  --verify-path-manifests
~~~

Нужны Git, Python 3.10+ и полная история выбранных refs. Ожидаемый результат:
172 upstream + 200 Qaspa-side строк, 141 overlap, 0 unreviewed commit/overlap rows,
успешная проверка manifests. Команда создаёт семь диагностических файлов,
не переносит commits и не меняет tracked ledger. Выходная директория находится
рядом с checkout и содержит временную диагностику; сохрани её при ошибке.

Отдельно проверь source-bound execution map:

~~~bash
python3 scripts/upstream-sync/check_implementation_map.py
~~~

Ожидается exact upstream membership, текущие 172 строки с теми же decisions,
совпадающие source evidence/disposition hashes и существующие package/DEC refs.
Этот read-only check также выполняется в CI. Он не принимает решения за владельца
и не подтверждает семантику будущего patch или runtime PASS.

Inventory check подтверждает полноту и согласованность записей с Git. Корректность
реализации подтверждают проверки соответствующего пакета. При изменении самого
инструмента выполни его [unit и real-Git CLI tests](../../../scripts/upstream-sync/README.md#safety-rules).

## 4. Порядок начала реализации

Следуй [готовой очереди](./IMPLEMENTATION.md#2-первые-пять-пакетов-для-реализации):

1. WP-00/01: refs, recovery, inventory, current master и PR #20 duplicate intake.
2. WP-02: сохранить qualified PR #23 spin/MASM slice с проверкой integration tree.
3. WP-10.A: xprv/WASM/typing и согласованный legacy JSON slice.
4. WP-11.A: Stratum bounds, lifecycle, metrics и selected arithmetic.
5. WP-07/WP-11.B: coinbase admission, defensive bounds и optional bookkeeping.
6. WP-05.BASELINE: named core guard/shutdown/notification/error/test corrections.

В карточках уже есть исходники, source SHA, действия и expected assertions.
Параллельно готовь identity/PQ contract, benchmark corpus и monetary harness.
Full plan H1–H4 служит историческим контекстом; точный текущий disposition и
подтверждённый already-present fix имеют приоритет над ранним общим заголовком.

Для зависимых форматов и правил используй [DECISIONS](./DECISIONS.md). Прототипы,
fixtures и независимые fixes можно делать до final protocol choice. До format
freeze нужны конкретные identity, ML-DSA suite, payout/output/opcode и policy
contracts; до activation — все совместные runtime gates. Предложенный MVP scope
остаётся рекомендацией до согласования. Передавай владельцу подготовленные варианты
и evidence; не запрашивай новое разрешение для обычных engineering choices.

## 5. Карточка каждого пакета

Карточки уже находятся в IMPLEMENTATION. При реализации добавляй фактический
результат по [шаблону §71](../RUSTY_KASPA_FULL_SYNC_PLAN.md#71-standard-work-package-template)
в описании integration PR или заметках к пакету:

1. **Вход:** Qaspa SHA, upstream SHA, выбранные paths/hunks, зависимости, исходные проверки.
2. **Изменение:** требуемое поведение, сохраняемые Qaspa-инварианты, затрагиваемые API/formats.
3. **Решение:** PORT/ADAPT либо обоснованное изменение прежнего решения; уже присутствующие части.
4. **Проверки:** точные команды, ожидаемые assertions, необходимые fixtures и проверяемые consumers.
5. **Выход:** собственный commit SHA, фактические результаты, CI/log/artifact links, остаточные ограничения.
6. **Оценка:** диапазон LOC отдельно для реализации, тестов и config/generated; сложность,
   уверенность в диапазоне по 10-балльной шкале с обоснованием. Надёжность
   реализации подтверждай gates, не заранее назначенным баллом.

Выделяй реальные связанные изменения, сохраняй текущие архитектурные границы
и стиль репозитория. Новые уровни абстракции должны решать конкретную задачу пакета.
Сумма исходных upstream patches не является сметой будущего Qaspa-кода.

## 6. Что сохранять в Qaspa

Проверяй [preservation contract](../RUSTY_KASPA_SYNC_RECONCILIATION.md#26-cross-package-dependency-graph-and-qaspa-feature-preservation-contract)
для каждого затронутого потребителя:

- идентичность сети, genesis, экономические правила и утверждённые активации;
- обязательную PQ-проверку защищённых расходов, ML-DSA и согласованную карту opcodes;
- wallet/master/delegation, форматы ключей, восстановление и совместимость клиентов;
- заявленные privacy/stealth свойства с фактически подтверждёнными ограничениями;
- Qaspa mass/fees, mining/Stratum и путь выплаты/расходования награды;
- source/history и контракты восстановленных services, controller, miner agent и UI.

Существующий source сохраняется; готовность каждой функции к запуску требует
собственного evidence. Смена signature assumptions, wire/storage formats или
consensus semantics относится к соответствующему связанному пакету.

## 7. Как подтверждать результат

- Выполняй целевые регрессии и downstream-проверки пакета. Full CI запускается
  по правилам репозитория; успешная сборка сама по себе не подтверждает runtime-свойство.
- Для CI записывай точный source SHA, base/test-merge, run/attempt, итог каждого
  обязательного job и необходимые logs/artifacts. После новых изменений прежний
  результат остаётся историческим evidence.
- Разделяй passed, failed, skipped и ignored. REVIEWED в ledger означает source review.
- Очередь, runner и выполняющийся CI требуют штатного ожидания. В это время продолжай
  независимую работу; не заменяй ожидание повторными запусками.
- Не ослабляй assertions, required checks или default package verification ради PASS.
  Проверяй причины ошибок и исправляй их в scope пакета.
- Для inventory сравнивай семь generated files с локальным результатом той же
  ревизии и записывай artifact digest. Для остальных artifacts указывай реально
  выполненный уровень проверки.
- Отдельный денежный E2E WP-13 выполняется в тестовой сети:
  **accepted block → PQ reward → maturity → CLI discovery/spend → подтверждение
  несколькими узлами → restore в чистый профиль → повторный spend**.
  Все необходимые шаги должны быть исполнены; пропуск шага сохраняет gate открытым.

Текущий repaired ML-DSA transaction test в PR #23 остаётся ignored своим harness.
Его компиляция проверена; отдельный запуск этого теста и полный денежный MVP E2E
не заявлены. Точная квалификация пробного переноса находится в VALIDATION.

## 8. Ветки, PR, ревью и агенты

- Одна основная интеграционная ветка и один основной implementation PR в этом
  репозитории, с логическими пакетами/коммитами и evidence index. Документационный
  PR #18 и ограниченная проба #23 сохраняют свои отдельные роли.
- Пушь законченные логические коммиты в рабочую ветку. Общая main/master и
  чужие незакоммиченные изменения сохраняются до разрешённой интеграции.
- Merge выполняется после разрешения владельца, требуемого независимого review
  и успешных обязательных checks. Branch protection сохраняется. Reviewer marker
  в TSV и self-review агента не являются GitHub APPROVED.
- Ревьюеров автоматически не назначай. Условия конкретного разрешения владельца
  должны быть явно зафиксированы.
- [PR #20 intake](../RUSTY_KASPA_SYNC_RECONCILIATION.md#18-pr-20-intake--paused-implementation-branch-not-an-upstream-commit-set):
  сверить commits/paths, дубликаты и зависимости, распределить core sync,
  Qaspa crypto/security и services. До решения по scope PR #20 остаётся PAUSED.
  Независимые corrections могут получить focused PR по этому routing.
- Агентам назначай ограниченные пакеты и отдельные worktrees при параллельной
  записи. Один ответственный собирает интеграцию; отдельный reviewer проверяет
  фактический diff и evidence. Source-review агента помогает ревью, но не заменяет
  требуемое независимое одобрение.
- Модель и effort задавай явно каждому агенту. Качество подтверждается результатом
  пакета и проверок; название модели не меняет acceptance gates.

### Claude Code: рекомендуемая конфигурация

Рекомендация для этой задачи: **Claude Opus 5.5, effort `high`** — ведущий
интегратор и reviewer сложных изменений; временно `xhigh` для consensus, database
migration, PQ/opcode/output и разбора противоречивых fixtures. **Claude Sonnet 5.5,
`high`** — ограниченные independent patches, tests и adapters; `medium` достаточно
для механических docs/typing задач с проверкой результата. Это инженерная
рекомендация, а не измеренный сравнительный benchmark на Qaspa.

~~~bash
claude --model claude-opus-5-5 --effort high
~~~

Для отдельного вспомогательного процесса:

~~~bash
claude --model claude-sonnet-5-5 --effort high
~~~

Модель/effort задавать явно и в definitions подагентов: подагент другой модели
может использовать собственный default effort. Проверять действующие настройки
через `/effort status`; `max` не нужен как постоянный default. Для параллельной
записи использовать отдельные worktrees; главный агент собирает и проверяет diff.
Независимое agent review полезно, но не заменяет требуемый GitHub APPROVED.

Названия моделей и CLI options сверены 2026-12-05 по официальным
[Claude Code model configuration](https://code.claude.com/docs/en/model-config) и
[Anthropic models overview](https://platform.claude.com/docs/en/models/overview).
При другой доступности account/provider выбрать доступную сопоставимую модель
явно и записать её; gates проекта остаются теми же.

## 9. Следующее обновление upstream

1. Зафиксировать новые refs, полный delta и recovery исходной версии.
2. Запустить [refresh tool](../../../scripts/upstream-sync/README.md) с новым набором refs.
3. Повторно использовать source evidence по неизменившимся SHA; path evidence —
   только при тех же delta statuses и base/upstream/Qaspa blobs.
4. Рассмотреть новые/изменённые записи, появившиеся как REVIEW_REQUIRED.
5. Пересмотреть применимость прежних решений, если появился новый consumer,
   выбран ранее отложенный пакет или изменились protocol/activation условия.
6. Обновить ledger/sidecars и execution map: один маршрут на каждый upstream SHA,
   известные package/DEC IDs, entry trigger и acceptance.
7. Проверить полноту и квалифицировать реальные
   implementation-пакеты. Исторический source review не переносит старый runtime PASS.

## 10. Что сообщать владельцу

Для каждого пакета: что изменилось и зачем; SHA/PR; что фактически проверено;
какие Qaspa-инварианты сохранены; что осталось; какая зависимость разблокирована.
Для необходимого решения владельца подготовь конкретные варианты и последствия.
Оценки объёма и уверенности отмечай как оценки и уточняй после первых реальных patches.

### Короткое сообщение для передачи задачи

> Начинай реализацию по START_HERE.md. В IMPLEMENTATION уже указана первая очередь,
> package cards, source SHA, порядок, зависимости и приёмка; execution map покрывает
> все 172 upstream commits. Сверь baseline/master и дубликаты PR #20, затем выполняй
> независимые пакеты в одной integration ветке/PR. Для ведущего Claude Code используй
> Opus 5.5 / high, для ограниченных помощников Sonnet 5.5 / high.
> Сохраняй Qaspa network/PQ/wallet/service contracts; каждый результат подтверждай
> exact-source tests и evidence. DECISIONS объясняет, что можно делать сейчас и
> какое согласование нужно перед format freeze или activation. PR #20 остаётся
> paused intake; runtime PASS и mainnet readiness не следуют из готовности плана.
