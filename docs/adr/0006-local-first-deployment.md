# ADR 0006: Local-first deployment

**Status:** Accepted

## Context

Research data can be sensitive even when sources are public, and default operation must not require a paid service.

## Decision

Ship Docker Compose with web, API, worker, PostgreSQL, Redis, MinIO, and Mailpit. Keep all default adapters and demo data offline/synthetic.

## Consequences

Organizations control data and backups but also own patching, TLS, identity lifecycle, and compliance.

## Alternatives considered

A mandatory hosted control plane and paid API dependencies were rejected.
