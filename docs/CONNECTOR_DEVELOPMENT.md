# Connector development

Connectors are replaceable, versioned adapters. They must not bypass raw-record preservation, workspace scoping, provenance, or review semantics.

```python
class RegistryConnector(Protocol):
    connector_id: str
    name: str
    jurisdiction: str
    source_type: str

    async def validate_config(self, config: dict) -> ValidationResult: ...
    async def fetch(self, request: ImportRequest) -> AsyncIterator[RawRecord]: ...
    async def normalize(self, record: RawRecord) -> list[NormalizedRecord]: ...
    async def healthcheck(self) -> ConnectorHealth: ...
```

## Required behavior

1. Validate credentials and public endpoints without echoing secrets.
2. Apply timeouts, retries with jitter, rate limits, pagination bounds, and maximum-record limits.
3. Preserve the raw response and source metadata before normalization.
4. Generate stable source-specific identifiers where the publisher provides them.
5. Keep original and normalized values.
6. Record connector, schema, and transformation versions on the import run.
7. Produce warnings and sampled errors without leaking payloads into logs.
8. Treat matches as candidates unless an explicitly configured exact-identifier policy applies.
9. Attribute the publisher and license.
10. Test fixtures offline; CI must not require external credentials.

## SSRF and network rules

User-configured URLs must use HTTP(S), resolve only to public addresses, and be revalidated after every redirect. Production deployments should enforce the same policy at an egress proxy because application DNS checks alone cannot eliminate rebinding risk.

## Testing a connector

Provide validation, pagination, retry, timeout, malformed-record, schema-drift, poisoned-value, duplicate-record, provenance, cancellation, and health tests. Include a small synthetic fixture and a data-source document update.
