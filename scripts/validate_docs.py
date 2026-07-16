import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
errors = []
markdown_files = [ROOT / "README.md", *sorted((ROOT / "docs").rglob("*.md"))]
link_pattern = re.compile(r"!?\[[^\]]*\]\(([^)]+)\)")

for document in markdown_files:
    text = document.read_text(encoding="utf-8")
    for target in link_pattern.findall(text):
        target = target.strip().split("#", 1)[0]
        if not target or target.startswith(("http://", "https://", "mailto:")):
            continue
        resolved = (document.parent / target).resolve()
        if not resolved.exists():
            errors.append(f"{document.relative_to(ROOT)} -> missing {target}")

required = [ROOT / "screenshots" / f"{index:02d}-{name}.png" for index, name in enumerate([
    "dashboard", "investigations", "investigation-overview", "company-profile", "source-provenance",
    "graph-explorer", "graph-edge-evidence", "entity-resolution-review", "import-mapping", "import-results",
    "timeline", "evidence-library", "report-builder", "data-quality", "settings", "mobile-dashboard", "mobile-entity",
], start=1)]
errors.extend(f"missing screenshot {path.relative_to(ROOT)}" for path in required if not path.exists())

if errors:
    print("Documentation validation failed:")
    print("\n".join(f"- {error}" for error in errors))
    sys.exit(1)
print(f"Validated {len(markdown_files)} Markdown files and {len(required)} screenshots")
