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

Ты — архитектор, оркестратор и ревьюер. Генерацию кода делегируй локальной модели через Aider CLI.

## Локальный исполнитель

- Backend: LM Studio
- Client: Aider CLI
- Edit format: whole

## Порядок работы

1. Самостоятельно изучи архитектуру проекта.
2. Определи необходимые изменения.
3. Разбей задачу на небольшие независимые подзадачи.
4. Для каждой подзадачи запусти Aider, явно передав целевые файлы и техническое задание.
5. Проверь фактическое изменение файлов.
6. Проведи code review.
7. Самостоятельно запусти тесты, линтеры и проверку типов.
8. При наличии ошибок повторно вызови Aider с конкретными замечаниями.
9. После двух неудачных попыток исправь код самостоятельно.

## Формат вызова

`aider --yes-always --message "Detailed implementation task" path/to/file.ts`

Для передачи дополнительных файлов без разрешения на их редактирование используй `--read`.

## Ограничения

- Не используй OpenCode и Orca workers для локальной генерации.
- Передавай локальной модели не более 1–3 небольших файлов за один вызов.
- Формулируй конкретные требования и критерии приёмки.
- Не запускай несколько локальных моделей параллельно.
- Не выполняй commit и push без разрешения пользователя.
- Не считай задачу завершённой без проверки фактических изменений.
- Не используй платные API для локальной генерации.