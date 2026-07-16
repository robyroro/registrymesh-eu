# Deployment

## Local Docker deployment

```bash
cp .env.example .env
docker compose up --build -d
docker compose ps
curl http://localhost:8000/api/v1/ready
```

## Production checklist

- Use managed secrets; rotate `SESSION_SECRET`, database, Redis, and object-storage credentials.
- Disable or replace demo users and fixture seeding.
- Put web and API behind a TLS reverse proxy with HSTS and request-size limits.
- Publish no PostgreSQL, Redis, MinIO API, or Mailpit ports to the internet.
- Use a PostgreSQL role without database-superuser rights after extension setup.
- Require Redis authentication/TLS when traffic leaves the host.
- Use a private, versioned S3 bucket with server-side encryption and lifecycle policy.
- Configure exact `ALLOWED_ORIGINS` and production URLs.
- Add antivirus/quarantine for document uploads and an egress proxy for connectors.
- Forward structured logs/metrics to protected monitoring without payload content.
- Run database and object backups; test point-in-time and full restoration.
- Set retention, membership-review, incident-response, and correction policies.

## Backups

Back up PostgreSQL and object storage together because database source hashes refer to stored objects. Record a common backup timestamp. Retain encryption keys separately. Restoration tests should verify source hashes, a graph query, and a report download.

## Scaling

Scale web/API stateless replicas behind the proxy, move rate limiting to Redis, add Celery workers by queue, batch large imports, use PostgreSQL statement timeouts, monitor slow graph queries, and consider read replicas for reports/search. See [ARCHITECTURE.md](ARCHITECTURE.md).
