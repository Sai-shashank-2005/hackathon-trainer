# ADR-0003: Immutable XP Ledger and Unique-Constraint First Blood

- **Status**: Accepted
- **Date**: 2026-12-02

## Context
Students must never be able to self-award XP, duplicate submissions must not grant duplicate rewards, and concurrent First Blood claims must be race-free.

## Decision
1. Enforce `xp_ledger` as append-only with `UNIQUE(idempotency_key)` and zero client write access.
2. Enforce First Blood atomically via `challenge_winners` `UNIQUE(task_id, win_type)` using `INSERT ... ON CONFLICT DO NOTHING RETURNING id` inside `evaluate_submission()`.
3. Maintain `user_stats` and `user_domain_stats` projections in the same DB transaction for fast leaderboards.

## Consequences
- Mathematical guarantee of at most one First Blood winner per task and zero duplicate XP grants under concurrency.
