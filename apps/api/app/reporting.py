import hashlib
import html
import json
from pathlib import Path

from reportlab.lib.colors import HexColor
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.platypus import PageBreak, Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle


DISCLAIMER = "RegistryMesh EU surfaces public-record connections and automated suggestions for human review. It does not determine wrongdoing."


def build_payload(investigation, evidence: list, entities: list, relationships: list, sources: dict) -> dict:
    source_list = []
    for source in sources.values():
        source_list.append({
            "id": source.id,
            "title": source.title,
            "publisher": source.publisher,
            "url": source.url,
            "accessed_at": source.accessed_at.isoformat(),
            "hash": source.file_hash,
        })
    return {
        "title": investigation.title,
        "status": investigation.status,
        "scope": investigation.scope,
        "questions": investigation.questions,
        "methodology": "Synthetic fixture records were preserved, normalized, matched with transparent rules, and selected through human-reviewable workflows.",
        "disclaimer": DISCLAIMER,
        "entities": [{"id": e.id, "name": e.name, "type": e.entity_type, "verification": e.review_state, "citations": e.source_ids} for e in entities],
        "relationships": [{"id": r.id, "type": r.relationship_type, "from": r.from_entity_id, "to": r.to_entity_id, "verification": r.verification_status, "explanation": r.explanation, "citations": r.source_ids} for r in relationships],
        "evidence": [{"title": item.title, "excerpt": item.excerpt, "source_id": item.source_document_id, "note": item.investigator_note} for item in evidence],
        "limitations": ["Demo data is entirely synthetic.", "Automated suggestions may be false positives.", "Absence of a record is not evidence of absence."],
        "sources": source_list,
        "hash_manifest": {item["id"]: item["hash"] for item in source_list},
    }


def render_markdown(payload: dict) -> str:
    lines = [f"# {payload['title']}", "", f"> {payload['disclaimer']}", "", "## Investigation scope", payload["scope"] or "No scope statement supplied.", "", "## Research questions"]
    lines += [f"- {q}" for q in payload["questions"]] or ["- No research question supplied."]
    lines += ["", "## Methodology", payload["methodology"], "", "## Key entities"]
    lines += [f"- **{e['name']}** ({e['type']}, {e['verification']}) [{', '.join(e['citations'])}]" for e in payload["entities"][:20]]
    lines += ["", "## Key relationships"]
    lines += [f"- `{r['type']}` — {r['verification']}: {r['explanation']} [{', '.join(r['citations'])}]" for r in payload["relationships"][:30]]
    lines += ["", "## Evidence table"]
    lines += [f"- **{e['title']}** — {e['excerpt']} [{e['source_id']}]" for e in payload["evidence"]]
    lines += ["", "## Data limitations"] + [f"- {item}" for item in payload["limitations"]]
    lines += ["", "## Source list"] + [f"- [{s['id']}] {s['title']} — {s['publisher']}; accessed {s['accessed_at']}; SHA-256 `{s['hash']}`" for s in payload["sources"]]
    return "\n".join(lines) + "\n"


def render_html(payload: dict) -> str:
    markdown = render_markdown(payload)
    blocks = []
    for line in markdown.splitlines():
        safe = html.escape(line)
        if line.startswith("# "):
            blocks.append(f"<h1>{safe[2:]}</h1>")
        elif line.startswith("## "):
            blocks.append(f"<h2>{safe[3:]}</h2>")
        elif line.startswith("- "):
            blocks.append(f"<li>{safe[2:]}</li>")
        elif line.startswith("> "):
            blocks.append(f"<aside>{safe[2:]}</aside>")
        elif line:
            blocks.append(f"<p>{safe}</p>")
    return "<!doctype html><html><head><meta charset='utf-8'><title>RegistryMesh EU report</title><style>body{font:15px system-ui;max-width:900px;margin:40px auto;color:#172033}h1{color:#0b3b61}h2{margin-top:32px;border-bottom:1px solid #ccd6e0;padding-bottom:8px}aside{background:#fff5d6;padding:16px;border-left:4px solid #e8a317}li{margin:8px 0}code{font-size:12px}</style></head><body>" + "".join(blocks) + "</body></html>"


def render_pdf(payload: dict, path: Path) -> None:
    styles = getSampleStyleSheet()
    styles["Title"].textColor = HexColor("#0B3B61")
    document = SimpleDocTemplate(str(path), pagesize=A4, leftMargin=20 * mm, rightMargin=20 * mm, topMargin=18 * mm, bottomMargin=18 * mm, title=payload["title"], author="RegistryMesh EU")
    story = [Paragraph(html.escape(payload["title"]), styles["Title"]), Spacer(1, 8 * mm), Paragraph(html.escape(payload["disclaimer"]), styles["Italic"]), Spacer(1, 8 * mm), Paragraph("Investigation scope", styles["Heading2"]), Paragraph(html.escape(payload["scope"] or "No scope statement supplied."), styles["BodyText"]), Paragraph("Methodology", styles["Heading2"]), Paragraph(html.escape(payload["methodology"]), styles["BodyText"]), PageBreak(), Paragraph("Key entities", styles["Heading2"])]
    rows = [["Entity", "Type", "State", "Source refs"]] + [[e["name"], e["type"], e["verification"], ", ".join(e["citations"])] for e in payload["entities"][:25]]
    table = Table(rows, colWidths=[60 * mm, 28 * mm, 32 * mm, 50 * mm], repeatRows=1)
    table.setStyle(TableStyle([("BACKGROUND", (0, 0), (-1, 0), HexColor("#DCEAF5")), ("GRID", (0, 0), (-1, -1), 0.3, HexColor("#A8B5C2")), ("FONTSIZE", (0, 0), (-1, -1), 7), ("VALIGN", (0, 0), (-1, -1), "TOP"), ("ROWBACKGROUNDS", (0, 1), (-1, -1), [HexColor("#FFFFFF"), HexColor("#F6F8FA")])]))
    story += [table, PageBreak(), Paragraph("Source list and hash manifest", styles["Heading2"])]
    for source in payload["sources"]:
        story.append(Paragraph(html.escape(f"[{source['id']}] {source['title']} — SHA-256 {source['hash']}"), styles["BodyText"]))
        story.append(Spacer(1, 2 * mm))
    document.build(story)


def write_report(payload: dict, report_format: str, output_dir: Path, report_id: str) -> tuple[Path, str]:
    output_dir.mkdir(parents=True, exist_ok=True)
    suffix = {"markdown": "md", "html": "html", "json": "json", "pdf": "pdf"}[report_format]
    path = output_dir / f"{report_id}.{suffix}"
    if report_format == "pdf":
        render_pdf(payload, path)
    elif report_format == "json":
        path.write_text(json.dumps(payload, indent=2), encoding="utf-8")
    elif report_format == "html":
        path.write_text(render_html(payload), encoding="utf-8")
    else:
        path.write_text(render_markdown(payload), encoding="utf-8")
    digest = hashlib.sha256(path.read_bytes()).hexdigest()
    return path, digest
