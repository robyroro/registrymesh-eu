# ADR 0001: Use PostgreSQL as the source of truth

**Status:** Accepted

## Context

The product needs transactional review, provenance joins, search, audit history, and bounded relationship traversal without unnecessary infrastructure.

## Decision

Store canonical entities, relationships, sources, investigations, reviews, and audits in PostgreSQL. Use `pg_trgm`, `unaccent`, and `fuzzystrmatch` where useful. SQLite is limited to local demonstration and tests.

## Consequences

Backups and authorization center on one datastore; recursive SQL supports graph neighborhoods. Extremely large search/graph workloads may later need read replicas or specialized indexes.

## Alternatives considered

Neo4j/AGE added operational complexity; a search engine was unnecessary for the initial target; SQLite lacks the required production concurrency and extensions.
