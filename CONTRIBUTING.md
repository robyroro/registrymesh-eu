# Contributing

Thank you for improving RegistryMesh EU. Contributions must preserve provenance, human review, lawful public-business scope, accessibility, and workspace isolation.

## Before opening a pull request

1. Open or reference an issue for substantial behavior changes.
2. Keep changes focused and include tests at the correct layer.
3. Run `make lint`, `make test`, `make test-e2e`, and `pnpm build`.
4. Update architecture, data-source, threat-model, or connector documentation when boundaries change.
5. Use synthetic fixtures; never commit real private-person data, credentials, tokens, or production exports.
6. Add a changelog entry for user-visible behavior.

Connector proposals must document source authority, access, license, jurisdiction, privacy, update cadence, identifiers, known gaps, rate limits, and offline tests. Security reports follow [SECURITY.md](SECURITY.md), never a public issue.

By submitting a contribution, you agree it is licensed under Apache-2.0 and that you have the right to provide it.
