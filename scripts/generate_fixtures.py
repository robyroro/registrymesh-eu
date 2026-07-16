import csv
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
TARGET = ROOT / "sample-data"
TARGET.mkdir(exist_ok=True)
records = [
    {"name": "Synthetic Harbor Archive SRL", "registration_number": "RO-IMP-1001", "vat": "RO99001001", "jurisdiction": "RO"},
    {"name": "Demo Alpine Records GmbH", "registration_number": "DE-IMP-1002", "vat": "DE99001002", "jurisdiction": "DE"},
    {"name": "Fixture Baltic Ledger OÜ", "registration_number": "EE-IMP-1003", "vat": "EE99001003", "jurisdiction": "EE"},
]
with (TARGET / "company-import.csv").open("w", newline="", encoding="utf-8") as handle:
    writer = csv.DictWriter(handle, fieldnames=list(records[0]))
    writer.writeheader()
    writer.writerows(records)
(TARGET / "company-import.json").write_text(json.dumps({"synthetic": True, "records": records}, indent=2), encoding="utf-8")
print(f"Generated {len(records)} synthetic records in {TARGET}")
