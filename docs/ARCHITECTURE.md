# RegistryMesh EU architecture

## System context

![System architecture](assets/system-architecture.svg)

Researchers use a Next.js interface to search public-business records, review candidate identity matches, inspect source-backed graphs, collect evidence, and export reports. FastAPI is the single authorization boundary. PostgreSQL is canonical for normalized records and graph relationships. Redis schedules asynchronous work, workers run connectors and reports, and local/S3-compatible object storage retains original documents and generated artifacts.

```mermaid
flowchart TB
    subgraph Clients[Client trust zone]
      Browser[Researcher browser]
      Accessible[Keyboard and table graph alternative]
    end
    subgraph App[Application trust zone]
      Web[Next.js web application]
      API[FastAPI API v1]
      Auth[Session validation + workspace RBAC]
      Limits[Rate + graph + upload limits]
      Worker[Celery worker pool]
      Scheduler[Scheduled connector sync]
      Reports[Citation-aware report pipeline]
    end
    subgraph Data[Data trust zone]
      DB[(PostgreSQL 16)]
      Redis[(Redis 7)]
      Objects[(MinIO / S3)]
      Audit[(Append-oriented audit events)]
    end
    subgraph External[Untrusted connector zone]
      Adapters[Connector adapters]
      Sources[Lawful public data sources]
      Uploads[User-supplied public files]
    end
    Browser -->|TLS| Web -->|credentialed API| API
    Accessible --> Web
    API --> Auth --> Limits
    Limits --> DB
    API --> Redis --> Worker
    Scheduler --> Redis
    Worker --> DB
    Worker --> Objects
    Worker --> Adapters --> Sources
    Uploads -->|validated bytes| API --> Objects
    API --> Reports --> Objects
    API --> Audit
```

## Container architecture

```mermaid
flowchart LR
    User[Researcher] --> Proxy[Production TLS reverse proxy]
    Proxy --> Web[web: Next.js 15]
    Proxy --> API[api: FastAPI]
    API --> PG[(postgres: PostgreSQL)]
    API --> R[(redis: broker/cache)]
    API --> M[(minio: objects)]
    API --> Mail[mailpit: development email]
    R --> W[worker: Celery]
    W --> PG
    W --> M
    W --> C[connector adapters]
    C --> F[fixture / lawful source]
    PG --> Backup[Encrypted database backups]
    M --> ObjectBackup[Versioned object backups]
```

Application containers run as non-root users. Datastores remain private to the Compose network; only the web, API, MinIO development console, and Mailpit development console publish ports.

## Data-ingestion sequence

![Data-ingestion flow](assets/data-ingestion-flow.svg)

```mermaid
sequenceDiagram
    actor Researcher
    participant Web
    participant API
    participant Queue
    participant Worker
    participant Connector
    participant DB
    participant Storage
    Researcher->>Web: Upload or request connector import
    Web->>API: POST /api/v1/imports
    API->>API: Authorize role, validate size/MIME/name
    API->>Storage: Store original bytes and SHA-256
    API->>DB: Create source document + import run
    API->>Queue: Enqueue import job (bulk/production)
    Queue->>Worker: import run ID + job ID
    Worker->>Connector: validate_config / fetch
    Connector-->>Worker: raw record stream
    Worker->>DB: Preserve immutable raw records
    Worker->>DB: Write normalized records with source IDs
    Worker->>DB: Generate resolution candidates + explanations
    Worker->>DB: Complete counts, versions, warnings, errors
    DB-->>Web: Import summary and review queue
    Researcher->>Web: Inspect candidate
    Web->>API: Confirm, reject, or postpone
```

Small local CSV/JSON imports run synchronously to give immediate feedback; the same import-run and raw-record boundaries are used. Duplicate file hashes create idempotent replay runs and do not duplicate a stored source.

## Entity-resolution sequence

![Entity-resolution flow](assets/entity-resolution-flow.svg)

```mermaid
sequenceDiagram
    participant Generator as Candidate generator
    participant Features as Feature comparator
    participant Score as Weighted scorer
    participant Reviewer
    participant Merge as Merge service
    participant DB
    Generator->>DB: Retrieve blocked candidate pairs
    Generator->>Features: Compare identifiers, names, addresses, dates
    Features->>Score: Positive and conflicting signals
    Score-->>DB: Score + breakdown + sources + explanation
    DB-->>Reviewer: Suggested / Needs Review
    Reviewer->>Merge: Confirm with canonical field decisions
    Merge->>DB: Snapshot source, target, and affected edges
    Merge->>DB: Move endpoints; retain all source IDs
    Merge->>DB: Write reviewer + audit event
    opt Reviewer reverses mistake
      Reviewer->>Merge: Undo merge ID
      Merge->>DB: Restore snapshot and write reversal event
    end
```

An exact identifier can justify an automatic-confirmation policy if deployment owners explicitly enable it. The default seeded workflow keeps candidates reviewable. A sanctions name match is always an unverified suggestion.

## Report-generation flow

![Report-generation flow](assets/report-generation-flow.svg)

```mermaid
flowchart LR
    I[Investigation scope and questions] --> Collector[Evidence collector]
    E[Evidence excerpts] --> Collector
    G[Selected entities and relationships] --> Collector
    S[Source documents and hashes] --> Collector
    Collector --> Labels[Fact / interpretation / suggestion labels]
    Labels --> Cite[Citation renderer]
    Cite --> Model[Format-neutral report payload]
    Model --> HTML[HTML]
    Model --> MD[Markdown]
    Model --> JSON[JSON]
    Model --> PDF[ReportLab PDF]
    HTML --> Hash[Artifact SHA-256]
    MD --> Hash
    JSON --> Hash
    PDF --> Hash
    Hash --> Storage[(Object storage)]
    Hash --> Audit[Report audit event]
```

## Data model

```mermaid
erDiagram
    WORKSPACE ||--o{ MEMBERSHIP : has
    USER ||--o{ MEMBERSHIP : belongs_to
    WORKSPACE ||--o{ INVESTIGATION : contains
    USER ||--o{ INVESTIGATION : owns
    WORKSPACE ||--o{ ENTITY : contains
    ENTITY ||--o{ ENTITY_ALIAS : has
    WORKSPACE ||--o{ SOURCE_DOCUMENT : contains
    IMPORT_RUN ||--o{ RAW_RECORD : preserves
    SOURCE_DOCUMENT ||--o{ RAW_RECORD : captured_as
    ENTITY ||--o{ RELATIONSHIP : from_entity
    ENTITY ||--o{ RELATIONSHIP : to_entity
    RELATIONSHIP ||--o{ RELATIONSHIP_EVIDENCE : has
    SOURCE_DOCUMENT ||--o{ RELATIONSHIP_EVIDENCE : supports
    ENTITY ||--o{ RESOLUTION_CANDIDATE : left
    ENTITY ||--o{ RESOLUTION_CANDIDATE : right
    RESOLUTION_CANDIDATE ||--o| MERGE_HISTORY : may_create
    INVESTIGATION ||--o{ NOTE : contains
    INVESTIGATION ||--o{ EVIDENCE_ITEM : contains
    SOURCE_DOCUMENT ||--o{ EVIDENCE_ITEM : cites
    INVESTIGATION ||--o{ REPORT : exports
    WORKSPACE ||--o{ AUDIT_EVENT : records
```

The current implementation stores entity aliases and provenance source IDs in JSON columns for compact read paths. High-volume deployments can normalize those arrays into `entity_aliases`, `entity_field_evidence`, and `relationship_evidence` join tables without changing API contracts. The migration documents PostgreSQL `pg_trgm`, `unaccent`, and `fuzzystrmatch` extensions.

## Trust boundaries

### Browser boundary

Browser input is untrusted. Sessions are HTTP-only; mutation requests require a custom anti-CSRF header. The web interface never supplies authorization decisions.

### API boundary

FastAPI validates typed payloads, resolves the active user and membership, enforces role rank and workspace predicates, assigns request IDs, rate-limits callers, and returns production-safe errors.

### Worker boundary

Workers receive identifiers and job parameters, not browser sessions. Connector credentials are read from the worker environment and must never enter raw records or logs.

### Connector boundary

Fetched data is untrusted and potentially poisoned. Adapters preserve raw content, version transformations, cap record counts, and produce warnings instead of silently coercing questionable values.

### Uploaded-file boundary

Extensions, declared MIME, selected magic signatures, size, and filenames are validated. Files are stored, hashed, and parsed as data; uploaded content is never executed. Production malware scanning is a recommended additional control.

### Object-storage boundary

Object keys are generated, not user paths. Production buckets require private access, TLS, versioning, lifecycle controls, and backups.

## Scaling strategy

- Composite workspace/type/name and workspace/edge indexes bound common reads.
- `pg_trgm` and `unaccent` enable indexed fuzzy search; OpenSearch is a future option, not a requirement.
- Cursor pagination can replace page/offset for very large mutable result sets.
- Import workers scale horizontally; connector rate limits remain adapter-specific.
- Bulk imports should use PostgreSQL COPY/staging tables and batch candidate generation.
- Graph queries cap depth, node count, edge count, and confidence; the client lazy-loads neighborhoods.
- Redis can cache high-frequency dashboard and bounded graph results using workspace/version keys.
- PostgreSQL partitioning is appropriate for raw records, audit events, and relationship history at high volume.
- Read replicas may serve search and report collection while all review/merge writes use the primary.
- S3-compatible storage scales source and report artifacts independently of the database.

The target profile is 100,000 entities, 500,000 relationships, 100,000 sources, and 20 concurrent users on a properly sized self-hosted deployment.

## Architectural decisions

See [ADRs](adr/): PostgreSQL source of truth, provenance-first modeling, human-reviewed resolution, connector interface, background jobs, local-first deployment, and synthetic demo data.
