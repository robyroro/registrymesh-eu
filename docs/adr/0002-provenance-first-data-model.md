# ADR 0002: Provenance-first data model

**Status:** Accepted

## Context

Researchers must reproduce every field, edge, event, and report statement.

## Decision

Preserve immutable raw records and source documents separately from normalized entities. Require source IDs on verified relationships and an explicit unverified-inference state otherwise. Store file and report hashes.

## Consequences

Storage and joins increase, but corrections and contradictory sources remain visible. APIs and exports can enforce citation rules.

## Alternatives considered

Overwriting source values was rejected; storing only a final graph was rejected because it loses transformation history.
