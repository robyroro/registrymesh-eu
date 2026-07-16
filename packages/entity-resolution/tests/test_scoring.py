from registrymesh_er import score_entities


def test_exact_identifier_outweighs_name_variation():
    left = {"normalized_name": "northstar", "jurisdiction": "RO", "identifiers": {"registration_number": "J40/1"}}
    right = {"normalized_name": "north star", "jurisdiction": "RO", "identifiers": {"registration_number": "J40/1"}}
    result = score_entities(left, right)
    assert result["score"] >= 115
    assert result["signals"][0]["code"] == "exact_registration"


def test_conflicting_registration_is_visible():
    left = {"normalized_name": "atlas", "jurisdiction": "RO", "identifiers": {"registration_number": "1"}}
    right = {"normalized_name": "atlas", "jurisdiction": "RO", "identifiers": {"registration_number": "2"}}
    result = score_entities(left, right)
    assert result["score"] < 0
    assert any(item["code"] == "conflicting_registration" for item in result["conflicts"])
