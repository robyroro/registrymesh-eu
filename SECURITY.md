# Security policy

## Supported versions

Security fixes are provided for the latest tagged minor release. The `main` branch is development code and should not be treated as a stable deployment channel.

| Version | Supported |
|---|---|
| Latest 0.x release | Yes |
| Older 0.x releases | No |

## Reporting a vulnerability

Do not open a public issue. Send a private report to `security@registrymesh.eu` with affected version, deployment shape, reproduction steps, impact, and any suggested mitigation. Do not include private-person data or secrets. Maintainers aim to acknowledge a complete report within five business days and coordinate disclosure after a fix is available.

This repository is not yet associated with a hosted bug-bounty program. Researchers must avoid accessing data that is not their own, service disruption, social engineering, and persistence.

## Security controls

- scrypt password hashing with unique salts;
- signed, expiring, HTTP-only session cookies (`Secure` in production);
- API-enforced workspace roles and workspace predicates;
- strict CORS allowlist and anti-CSRF mutation header;
- request IDs, structured logs, bounded rate limiting, and audit events;
- parameterized SQLAlchemy operations;
- upload size, extension, MIME, selected signature, filename, and path controls;
- SHA-256 source and report integrity records;
- public-URL SSRF policy;
- graph depth and node safeguards;
- non-root application containers;
- pnpm dependency-build allowlist and automated dependency review.

## Limitations

The default rate limiter is process-local. Production multi-replica deployments should use a Redis-backed limiter. The application does not bundle antivirus, MFA, SSO, WORM storage, an egress proxy, or formal evidence certification. See [docs/THREAT_MODEL.md](docs/THREAT_MODEL.md).

## Deployment recommendations

Terminate TLS at a maintained reverse proxy, keep databases and object storage private, rotate all development credentials, use a secret manager, enable backups and restoration tests, restrict connector egress, monitor authorization failures, and review dependencies and images continuously.
