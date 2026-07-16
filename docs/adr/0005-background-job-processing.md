# ADR 0005: Background job processing

**Status:** Accepted

## Context

Bulk imports, normalization, matching, reports, rendering, and scheduled synchronization can outlive an HTTP request.

## Decision

Use Celery with Redis. Carry job IDs and import-run IDs through structured logs and persisted summaries. Keep small local previews synchronous.

## Consequences

Workers scale independently and failed work can retry; Redis becomes an operational dependency and tasks must be idempotent.

## Alternatives considered

In-process FastAPI tasks lack durable scheduling; a larger streaming platform was excessive for the initial deployment target.
