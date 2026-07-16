# ADR 0004: Connector plugin interface

**Status:** Accepted

## Context

European public sources differ in access, schema, license, jurisdiction, and reliability.

## Decision

Define adapters with configuration validation, async fetch, normalization, and health checks. Run them behind import-run, raw-record, version, and provenance boundaries.

## Consequences

Live sources can be added without changing the core model; connector authors must supply offline fixtures and source documentation.

## Alternatives considered

Embedding source-specific code in API endpoints was rejected; a generic scraper was rejected because source semantics require explicit adapters.
