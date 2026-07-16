# Privacy guide

RegistryMesh EU is self-hosted and does not send research data to a RegistryMesh-operated cloud service. Deployment operators are responsible for controller/processor roles and local law.

## Data scope

The intended scope is public-business data: companies, public-record officers acting in business roles, public authorities, addresses published for business purposes, notices, awards, grants, trademarks, sanctions lists, and source documents. The platform deliberately omits private emails, phone enrichment, credentials, biometrics, location tracking, and sensitive-person profiling.

## Retention and deletion

Operators should define retention by source license, investigation purpose, legal basis, and risk. Deleting a source may affect downstream provenance; the application should record the audit event and either delete dependent material or mark it unavailable according to policy. Database and object-storage backups require aligned expiration.

## Access and isolation

Roles are Owner, Administrator, Investigator, Reviewer, and Viewer. API authorization and workspace filters are mandatory. Operators should regularly review memberships and terminate unused accounts.

## Data-subject and correction handling

Preserve the original public source, record correction requests, distinguish source error from platform transformation error, and document canonical-value decisions. A merge can be reversed. Do not rewrite raw source history to conceal a prior value.

## Telemetry

The default application emits local structured operational logs and metrics. Logs exclude passwords, session tokens, connector secrets, raw uploaded payloads, and evidence excerpts. Operators control log retention and external export.
