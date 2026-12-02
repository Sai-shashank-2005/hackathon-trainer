# ADR-0001: Modular Monolith with Next.js App Router and Supabase

- **Status**: Accepted
- **Date**: 2026-12-02

## Context
DEVQUEST serves 100–200 students initially with strict security, atomic gamification, and rapid iteration.

## Decision
Adopt a **Next.js App Router + Supabase PostgreSQL modular monolith** (`src/modules/*`), using PostgreSQL `SECURITY DEFINER` RPCs for multi-table ACID transactions and Supabase Edge Functions only for scheduled cron jobs. Explicitly exclude microservices, Kafka, and Redis.

## Consequences
- Single deployable unit, zero distributed-transaction overhead, full TypeScript + Zod + PostgreSQL type safety.
- Clear module boundaries allow future extraction only if scale demands it.
