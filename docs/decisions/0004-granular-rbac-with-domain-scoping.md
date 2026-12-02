# ADR-0004: Additive RBAC with Resource-Scoped Domain Managers

- **Status**: Accepted
- **Date**: 2026-12-02

## Context
DEVQUEST requires distinct operational roles (`evaluator`, `domain_manager`, `event_manager`, `training_admin`, `super_admin`) where a Domain Manager can only manage assigned domains.

## Decision
Use `user_roles` for additive system roles paired with `domain_managers(domain_id, user_id)` for per-domain scoping, enforced both in `/api/v1` guards and PostgreSQL RLS (`has_role()`, `manages_domain()`).

## Consequences
- Least privilege enforced at the database layer; domain managers cannot access unassigned domains or global user/role administration.
