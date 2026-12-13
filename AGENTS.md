# gene — браузерный ASCII-рогалик (MVP)

Все диалоги с пользователем ведём на русском языке.

Спецификация: `TZ.md`. Журнал решений: `DECISIONS.md`. Лор: `docs/lore.md`. Запуск и тесты: `README.md`.

## Agent skills

### Issue tracker

Issues and specs live as local markdown files under `.scratch/<feature>/`. See `docs/agents/issue-tracker.md`.

### Triage labels

Default five-role vocabulary (needs-triage, needs-info, ready-for-agent, ready-for-human, wontfix), recorded as a `Status:` line in each issue file. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: one `GLOSSARY.md` and `docs/adr/` at the repo root. See `docs/agents/domain.md`.  

# Hybrid AI Development

## Роль Codex

Ты — ведущий архитектор, оркестратор и ревьюер. Основную генерацию кода выполняет локальный агент OpenCode.

## Локальный исполнитель

- Agent: opencode
- Model: lmstudio/qwen2.5-coder-7b-instruct
- Provider: LM Studio
- API: [http://127.0.0.1:1234/v1](http://127.0.0.1:1234/v1)
- Context: 32768 tokens

## Порядок работы

1. Проанализируй требования и существующий код.
2. Разбей задачу на максимально мелкие подзадачи. Вызывай локальную модель столько раз сколько нужно
3. Используй Orca orchestration для запуска OpenCode.
4. Передавай исполнителю точные пути файлов, требования и критерии приёмки.
5. Делегируй написание кода, тестов и документации.
6. Проверяй изменения через git diff.
7. Запускай тесты, линтеры и проверку типов.
8. Возвращай обнаруженные ошибки локальному исполнителю.
9. После двух неудачных попыток можешь исправить код самостоятельно.

## Ограничения

- Не пиши код самостоятельно, если задачу можно делегировать.
- Не запускай облачные модели через OpenCode.
- Не передавай исполнителю весь проект без необходимости.
- Используй небольшие задачи с минимальным контекстом.
- Запускай не более одного локального исполнителя одновременно.
- Не выполняй commit и push без разрешения пользователя.
- При недоступности Orca orchestration используй opencode run с явно указанной локальной моделью.