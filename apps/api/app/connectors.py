import csv
import io
import json
from collections.abc import AsyncIterator
from dataclasses import dataclass
from typing import Any, Protocol

from .normalization import normalize_company_name, normalize_identifier


@dataclass
class ValidationResult:
    valid: bool
    warnings: list[str]


@dataclass
class ImportRequest:
    parameters: dict[str, Any]


@dataclass
class RawRecordValue:
    payload: dict[str, Any]


@dataclass
class ConnectorHealth:
    status: str
    detail: str


class RegistryConnector(Protocol):
    connector_id: str
    name: str
    jurisdiction: str
    source_type: str

    async def validate_config(self, config: dict) -> ValidationResult: ...
    async def fetch(self, request: ImportRequest) -> AsyncIterator[RawRecordValue]: ...
    async def normalize(self, record: RawRecordValue) -> list[dict]: ...
    async def healthcheck(self) -> ConnectorHealth: ...


FIXTURE_CONNECTORS = [
    {"id": "company-registry-fixture", "name": "Company registry demo", "jurisdiction": "EU", "source_type": "company", "mode": "synthetic fixture", "healthy": True},
    {"id": "procurement-fixture", "name": "EU procurement demo", "jurisdiction": "EU", "source_type": "procurement", "mode": "synthetic fixture", "healthy": True},
    {"id": "grants-fixture", "name": "EU grants demo", "jurisdiction": "EU", "source_type": "grant", "mode": "synthetic fixture", "healthy": True},
    {"id": "sanctions-fixture", "name": "Sanctions matching demo", "jurisdiction": "EU", "source_type": "sanction", "mode": "synthetic fixture", "healthy": True},
    {"id": "csv-json", "name": "CSV / JSON upload", "jurisdiction": "user supplied", "source_type": "structured records", "mode": "local", "healthy": True},
    {"id": "local-document", "name": "Local document", "jurisdiction": "user supplied", "source_type": "document", "mode": "local", "healthy": True},
]


def parse_structured(content: bytes, filename: str) -> list[dict]:
    text = content.decode("utf-8-sig")
    if filename.lower().endswith(".json"):
        value = json.loads(text)
        records = value if isinstance(value, list) else value.get("records", [value])
        if not all(isinstance(item, dict) for item in records):
            raise ValueError("JSON records must be objects")
        return records
    reader = csv.DictReader(io.StringIO(text))
    if not reader.fieldnames or len(set(reader.fieldnames)) != len(reader.fieldnames):
        raise ValueError("CSV requires unique column names")
    return [dict(row) for row in reader]


def preview_records(records: list[dict], mapping: dict[str, str] | None = None) -> dict:
    mapping = mapping or {}
    columns = list(records[0]) if records else []
    inferred = {}
    for column in columns:
        values = [row.get(column) for row in records[:25] if row.get(column) not in (None, "")]
        inferred[column] = "number" if values and all(str(value).replace(".", "", 1).isdigit() for value in values) else "text"
    return {"columns": columns, "inferred_types": inferred, "mapping": mapping, "sample": records[:5], "record_count": len(records)}


def normalize_imported_company(row: dict, mapping: dict[str, str]) -> dict:
    def value(target: str) -> str:
        source = next((key for key, mapped in mapping.items() if mapped == target), target)
        return str(row.get(source, "")).strip()
    name = value("name")
    return {
        "entity_type": "company",
        "name": name,
        "normalized_name": normalize_company_name(name),
        "jurisdiction": value("jurisdiction") or "EU",
        "identifiers": {
            "registration_number": normalize_identifier(value("registration_number")),
            "vat": normalize_identifier(value("vat")),
        },
        "attributes": {"imported_fields": row},
    }
