# Entity resolution

RegistryMesh EU uses explainable, deterministic scoring. An entity-resolution candidate stores both entity IDs, score, positive signals, conflicts, explanation, source references, review state, reviewer, and review time.

## Candidate generation

Candidate pairs may be blocked by exact registration/VAT ID, normalized or fuzzy name, shared address, officer, website domain, jurisdiction, incorporation date, legal form, or source-specific ID. Removing a legal suffix only improves comparison; it is never identity proof.

## Default weights

| Signal | Impact |
|---|---:|
| Exact registration | +100 |
| Exact VAT | +95 |
| Exact normalized name | +45 |
| High fuzzy name | +25 |
| Same jurisdiction | +15 |
| Same address | +20 |
| Same domain | +20 |
| Shared officer | +10 |
| Conflicting registration | -100 |
| Different jurisdiction without evidence | -25 |
| Conflicting incorporation date | -20 |

Weights live in `packages/entity-resolution/registrymesh_er/scoring.py` and can be overridden. Review thresholds are a policy layer; the score itself is not a probability.

## Review and merge

Reviewers inspect normalized and original values, sources, breakdown, conflicts, and relationship impact. Confirmation snapshots source/target values and affected endpoints, retains all source references, redirects the source entity, and writes an audit event. Undo restores the snapshot. Rejection and postponement are also audited.

## Sanctions safety

Name-only sanctions matching always creates an `unverified_inference` relationship/candidate. It must not automatically merge, designate, or assert that a person/company appears on a list. Verify against the official list, identifiers, dates, aliases, and jurisdiction.
