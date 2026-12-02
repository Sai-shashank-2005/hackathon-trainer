# ADR-0002: Data-Driven Domains and Immutable Published Task Versioning

- **Status**: Accepted
- **Date**: 2026-12-02

## Context
The initial release launches only the GitHub domain as active while 7 other domains appear as `coming_soon`. Future domains, tasks, quizzes, and games must be added by admins without code changes, and editing a published task must not corrupt historical submissions.

## Decision
Model `domains`, `levels`, `content_cards`, `tasks`, `task_steps`, `task_prerequisites`, and `task_resources` dynamically in PostgreSQL. Bind every `submissions` row to an immutable `task_versions` snapshot (`task_version_id`).

## Consequences
- Zero hardcoded domain logic; GitHub is purely seed data.
- Safe curriculum iteration: admins can edit tasks without invalidating prior student work.
