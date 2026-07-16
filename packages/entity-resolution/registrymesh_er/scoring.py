from difflib import SequenceMatcher
from typing import Any

DEFAULT_WEIGHTS = {
    "exact_registration": 100,
    "exact_vat": 95,
    "exact_name": 45,
    "fuzzy_name": 25,
    "same_jurisdiction": 15,
    "same_address": 20,
    "same_domain": 20,
    "shared_officer": 10,
    "conflicting_registration": -100,
    "different_jurisdiction": -25,
    "conflicting_incorporation": -20,
}


def score_entities(left: dict[str, Any], right: dict[str, Any], weights: dict[str, int] | None = None) -> dict:
    weights = {**DEFAULT_WEIGHTS, **(weights or {})}
    signals, conflicts = [], []
    score = 0

    def add(code: str, detail: str, conflict: bool = False):
        nonlocal score
        impact = weights[code]
        score += impact
        (conflicts if conflict else signals).append({"code": code, "impact": impact, "detail": detail})

    li, ri = left.get("identifiers", {}), right.get("identifiers", {})
    if li.get("registration_number") and li.get("registration_number") == ri.get("registration_number"):
        add("exact_registration", "Exact registration-number match")
    elif li.get("registration_number") and ri.get("registration_number"):
        add("conflicting_registration", "Registration numbers conflict", True)
    if li.get("vat") and li.get("vat") == ri.get("vat"):
        add("exact_vat", "Exact VAT-number match")
    ln, rn = left.get("normalized_name", ""), right.get("normalized_name", "")
    ratio = SequenceMatcher(None, ln, rn).ratio() if ln and rn else 0
    if ln == rn and ln:
        add("exact_name", "Exact normalized-name match")
    elif ratio >= 0.82:
        add("fuzzy_name", f"Name similarity {ratio:.0%}")
    if left.get("jurisdiction") == right.get("jurisdiction"):
        add("same_jurisdiction", "Same jurisdiction")
    else:
        add("different_jurisdiction", "Jurisdictions differ", True)
    la, ra = left.get("attributes", {}), right.get("attributes", {})
    if la.get("address") and la.get("address") == ra.get("address"):
        add("same_address", "Same normalized address")
    if la.get("website_domain") and la.get("website_domain") == ra.get("website_domain"):
        add("same_domain", "Same website domain")
    if la.get("incorporation_date") and ra.get("incorporation_date") and la["incorporation_date"] != ra["incorporation_date"]:
        add("conflicting_incorporation", "Incorporation dates conflict", True)
    return {"score": score, "signals": signals, "conflicts": conflicts, "name_similarity": ratio}
