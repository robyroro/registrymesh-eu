# Third-party notices

RegistryMesh EU is distributed under the Apache License 2.0. Its dependencies remain under their respective licenses. This file is a practical index, not a replacement for the license text shipped by each dependency.

| Area | Principal packages | Typical license family |
|---|---|---|
| Web | Next.js, React, TanStack Query, React Flow, Dagre, Lucide | MIT |
| API | FastAPI, SQLAlchemy, Alembic, Pydantic, Structlog | MIT or BSD |
| Worker and storage | Celery, Redis client, boto3/botocore | BSD or Apache-2.0 |
| Reporting | ReportLab | BSD |
| Test and quality | Playwright, Vitest, Ruff, pytest, ESLint, Prettier | Apache-2.0, MIT, or MIT-compatible |
| Container services | PostgreSQL, Redis, MinIO, Mailpit | PostgreSQL, BSD, AGPL-3.0, MIT |

Exact package names and pinned versions are recorded in `pnpm-lock.yaml`, `apps/api/requirements.txt`, and `apps/api/requirements-dev.txt`. Before redistributing a built image, generate a dependency-specific software bill of materials and retain all required notices. MinIO's AGPL terms are particularly relevant when distributing modified MinIO binaries; RegistryMesh communicates with an unmodified external MinIO service through its S3 API.

No third-party source code is copied into this repository beyond normal generated lockfile metadata.
