# Synthetic demo data

The demo is deterministic and entirely fictional. It exists to exercise duplicates, conflicts, provenance, graph density, imports, review, reports, and mobile layouts without exposing real-person information.

## Scale

- 42 companies, 27 fictional public-record officers, 32 addresses;
- 20 procurement notices, 10 grants, 10 trademarks;
- 6 public authorities and 6 sanctions-name candidates;
- 80 synthetic source documents and 212 relationships;
- ten EU jurisdiction codes;
- three seeded investigations.

## Investigations

1. **Shared Address Network** — companies and a shared registered-address cluster.
2. **Procurement Relationships** — issuing authorities, notices, awards, and suppliers.
3. **Entity Resolution Review** — exact-ID candidate, conflicting-ID candidate, and rejected false positive.

## Safety markers

Fixture source metadata contains `"synthetic": true`. URLs use reserved `.invalid` domains. Sanctions fixtures say that they are matching QA, not real designations. Officer names are fictional and appear only in public-business roles.

Regenerate fixtures with `python scripts/generate_fixtures.py`; reset the local database with `make reset`.
