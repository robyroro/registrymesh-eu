# Threat model

## Scope and assumptions

RegistryMesh EU processes untrusted public records and investigator uploads inside a multi-user workspace. It is not an anonymity system, malware sandbox, legal decision engine, or high-assurance evidence vault. Deployment owners secure hosts, networks, backups, identity lifecycle, and jurisdictional compliance.

| Threat | Abuse path | Existing controls | Recommended deployment control | Residual risk |
|---|---|---|---|---|
| Malicious upload | Polyglot, oversized file, parser exploit, path traversal | Extension/MIME/signature/size checks; generated storage path; sanitized name; no execution; SHA-256 | Antivirus/CDR service, parser sandbox, storage quarantine | Parser zero-days |
| SSRF | URL import reaches loopback, RFC1918, link-local, metadata service, or redirect | HTTP(S)-only parsing; DNS resolution; private/loopback/link-local/reserved/multicast blocks | Egress proxy with DNS rebinding protection; revalidate every redirect | DNS rebinding without egress enforcement |
| Poisoned source data | Crafted values create false links or misleading fields | Immutable raw payload, source attribution, transformation version, warnings, human review | Connector allowlist, signed fixture releases, source quality policy | Legitimate sources may contain errors |
| Privilege escalation | Viewer calls mutation endpoint directly | API role rank checks; membership lookup on every request; UUID resources | SSO/MFA gateway, periodic access review | Compromised privileged session |
| Cross-workspace access | Guess UUID belonging to another workspace | Workspace predicate on detail/list/mutation paths; isolation tests | Database row-level security as defense in depth | Missed predicate in future endpoint |
| Graph resource exhaustion | Very deep/high-degree traversal | Server maximum depth/nodes, per-query limits, rate limiter, bounded edge fetch | Reverse-proxy limits, statement timeout, workload metrics | Adversarial repeated bounded queries |
| Report injection | Source text injects HTML/Markdown/PDF markup | HTML escaping; ReportLab Paragraph escaping; structured payload; CSP | Treat exported HTML as untrusted when moved elsewhere | Markdown consumers vary in sanitization |
| Connector credential leakage | Error/raw record/log captures secret | Secrets from environment; structured logs avoid payloads; no secrets in audit details | Secret manager, scoped credentials, rotation, redaction tests | Third-party SDK logging |
| Session theft / CSRF | Browser cookie reused or cross-site mutation | HTTP-only, signed, expiring cookie; `Secure` in production; SameSite=Lax; custom mutation header; exact CORS | TLS/HSTS, short session lifetime, MFA gateway | Endpoint XSS or compromised browser |
| Dependency compromise | Malicious transitive package or image | Lockfile, explicit pnpm build-script allowlist, Dependabot, audit, CodeQL, Trivy-ready CI | Pin image digests, SBOM/signing, delayed upgrades | Maintainer/package compromise |
| Audit tampering | Privileged user modifies evidence history | Separate audit table, actor/request IDs, source and report hashes | Append-only DB permissions, external log sink, signed exports | Database owner can alter records |
| Private-person misuse | Public officer record used for harassment or profiling | Public-business scope, no private contact enrichment, ethics warnings, RBAC | DPIA, retention policy, access review, acceptable-use enforcement | Misinterpretation of lawful public data |

## Security invariants

1. No relationship is returned to the graph without source metadata or an explicit unverified-inference state.
2. No sanctions name candidate becomes a designation or merge automatically.
3. Raw source records are not overwritten by normalization or merge operations.
4. Authorization is enforced by the API, not by hidden controls.
5. Graph and upload work is bounded before expensive processing.
6. Secrets, passwords, session tokens, uploaded payloads, and source excerpts are excluded from logs.

## Out of scope for the default demo

Enterprise SSO/MFA, hardware-backed signing, antivirus, a dedicated egress proxy, immutable WORM storage, database row-level security, and formal evidence-chain certification are deployment extensions, not bundled claims.
