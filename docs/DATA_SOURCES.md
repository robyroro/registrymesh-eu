# Data sources

## Bundled data

Every record included in `sample-data`, the seed generator, and screenshots is synthetic. Reserved/example-style names and fixture publishers are used. No live registry, TED, grant, trademark, or sanctions API is queried by the default demo.

| Connector | Included behavior | Live integration claim |
|---|---|---|
| CSV / JSON | Upload, preview, type inference, mapping, validation, raw preservation | Local user-supplied data only |
| Company registry fixture | Multi-jurisdiction companies, officers, duplicates, conflicts | None |
| Procurement fixture | Authorities, notices, awards, values, CPV codes | None |
| Grants fixture | Authorities, beneficiaries, dates, amounts | None |
| Sanctions fixture | Name-only false-positive review examples | None; not a designation list |
| Local document | PDF, CSV, JSON, XML, HTML, and text storage/hashing | Local user-supplied data only |

## Adding a source

Before enabling a live adapter, document publisher authority, access method, jurisdiction, license, terms, update cadence, fields, personal-data scope, retention, attribution, reliability, rate limits, deletion/correction process, transformation versions, and known failure modes.

Public availability is not the same as unrestricted reuse. Deployers must assess database rights, copyright, privacy, official-register terms, and cross-border handling.
