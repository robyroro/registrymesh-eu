# ADR 0007: Synthetic demo data

**Status:** Accepted

## Context

Screenshots, tests, and demonstrations need realistic networks without making allegations or exposing private-person data.

## Decision

Generate fictional companies, public-record officers, sources, awards, duplicates, conflicts, and sanctions-name candidates. Mark metadata as synthetic and use reserved URLs.

## Consequences

The complete product can run offline and safely; fixture behavior must never be described as live source integration.

## Alternatives considered

Real company/officer examples and anonymized production exports were rejected because re-identification and reputational risk remain.
