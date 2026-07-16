# ADR 0003: Human-reviewed entity resolution

**Status:** Accepted

## Context

Fuzzy matching can create harmful false identities, especially for people and sanctions data.

## Decision

Use transparent weighted signals and conflicts, store the breakdown, require review for ambiguous candidates, and make merges reversible. Name-only sanctions suggestions never auto-confirm.

## Consequences

Review requires time but produces accountable decisions. Exact-identifier automation remains a configurable policy rather than hidden behavior.

## Alternatives considered

Opaque ML/LLM matching and unconditional threshold merges were rejected because explanations and reversal safety are essential.
