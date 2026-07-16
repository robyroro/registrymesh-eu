import re
import unicodedata
from datetime import date
from urllib.parse import urlparse

LEGAL_FORMS = {
    "srl", "sa", "gmbh", "ag", "bv", "nv", "sas", "sarl", "sp z oo", "ab", "as", "oy",
    "ltd", "plc", "ou", "kft", "sro",
}


def fold(value: str) -> str:
    return "".join(char for char in unicodedata.normalize("NFKD", value) if not unicodedata.combining(char))


def normalize_company_name(value: str) -> str:
    text = fold(unicodedata.normalize("NFKC", value)).casefold()
    text = re.sub(r"[^\w\s]", " ", text)
    text = re.sub(r"\b(?:s\s+r\s+l|s\s+r\s+o|a\s+s|o\s+u|sp\s+z\s+o\s+o)\s*$", "", text)
    tokens = [token for token in text.split() if token not in LEGAL_FORMS]
    return " ".join(tokens)


def normalize_identifier(value: str) -> str:
    return re.sub(r"[^A-Z0-9]", "", fold(value).upper())


def normalize_person_name(value: str) -> str:
    return " ".join(re.sub(r"[^\w\s'-]", " ", fold(value).casefold()).split())


def normalize_address(value: str) -> str:
    replacements = {"street": "st", "strada": "str", "avenue": "ave", "boulevard": "blvd"}
    text = " ".join(re.sub(r"[^\w\s]", " ", fold(value).casefold()).split())
    return " ".join(replacements.get(token, token) for token in text.split())


def normalize_url(value: str) -> str:
    parsed = urlparse(value.strip())
    host = (parsed.hostname or "").lower()
    return host.removeprefix("www.")


def quality_checks(entity: dict) -> list[dict]:
    alerts = []
    identifiers = entity.get("identifiers", {})
    if entity.get("entity_type") == "company" and not identifiers.get("registration_number"):
        alerts.append({"code": "missing_identifier", "severity": "warning", "message": "No registration number"})
    incorporation = entity.get("attributes", {}).get("incorporation_date")
    if incorporation and incorporation > date.today().isoformat():
        alerts.append({"code": "future_incorporation", "severity": "error", "message": "Incorporation date is in the future"})
    return alerts
