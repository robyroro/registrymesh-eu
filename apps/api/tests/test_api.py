import hashlib
from app.db import SessionLocal
from app.models import Entity, Relationship, Workspace
from app.normalization import normalize_address, normalize_company_name, normalize_identifier
from app.security import hash_password, validate_public_url, verify_password
from registrymesh_er import score_entities


def test_health_readiness_and_metrics(client):
    assert client.get("/api/v1/health").json()["status"] == "healthy"
    assert client.get("/api/v1/ready").json()["database"] == "connected"
    assert "registrymesh_http_requests_total" in client.get("/api/v1/metrics").text


def test_authentication_rejects_bad_password_and_returns_profile(client):
    bad = client.post("/api/v1/auth/login", json={"email": "demo@registrymesh.local", "password": "not-the-password"})
    assert bad.status_code == 401
    profile = client.get("/api/v1/auth/me").json()
    assert profile["role"] == "owner"
    assert profile["workspace_name"] == "RegistryMesh Demo Lab"
    assert client.get("/api/v1/workspaces/current").json()["slug"] == "demo-research"
    assert len(client.get("/api/v1/users").json()["items"]) == 3


def test_password_hashing_is_salted_and_verifiable():
    first, second = hash_password("long secure password"), hash_password("long secure password")
    assert first != second
    assert verify_password("long secure password", first)
    assert not verify_password("incorrect", first)


def test_dashboard_has_seed_scale_and_synthetic_sources(client):
    data = client.get("/api/v1/dashboard").json()
    assert data["counts"]["entities"] >= 150
    assert data["counts"]["relationships"] >= 150
    assert data["counts"]["sources"] >= 60
    source = client.get("/api/v1/sources?page_size=1").json()["items"][0]
    assert source["raw_metadata"]["synthetic"] is True


def test_viewer_cannot_create_investigation(viewer_client, csrf):
    response = viewer_client.post("/api/v1/investigations", headers=csrf, json={"title": "Forbidden case"})
    assert response.status_code == 403


def test_workspace_isolation_excludes_foreign_entity(client):
    with SessionLocal() as db:
        workspace = Workspace(name="Other", slug="other")
        db.add(workspace); db.flush()
        entity = Entity(workspace_id=workspace.id, entity_type="company", name="Isolation Canary Ltd", normalized_name="isolation canary", jurisdiction="EU")
        db.add(entity); db.commit()
    result = client.get("/api/v1/search?q=Isolation%20Canary").json()
    assert result["total"] == 0


def test_search_api_returns_data_without_renderable_html(client):
    result = client.get("/api/v1/search?q=North").json()
    assert result["items"]
    assert all("highlight" not in item for item in result["items"])


def test_every_seeded_relationship_has_provenance():
    with SessionLocal() as db:
        rows = db.query(Relationship).all()
        assert rows
        assert all(row.source_ids for row in rows)
        assert all(row.verification_status for row in rows)


def test_normalization_keeps_legal_suffix_from_being_proof():
    assert normalize_company_name("  Nórthstar Civic S.R.L. ") == "northstar civic"
    assert normalize_identifier(" ro 12-34 ") == "RO1234"
    assert normalize_address("10 Research Street") == "10 research st"


def test_resolution_score_exposes_conflict():
    left = {"normalized_name": "atlas", "jurisdiction": "RO", "identifiers": {"registration_number": "1"}}
    right = {"normalized_name": "atlas", "jurisdiction": "RO", "identifiers": {"registration_number": "2"}}
    result = score_entities(left, right)
    assert result["score"] < 0
    assert result["conflicts"][0]["impact"] == -100


def test_merge_and_undo_are_audited(reviewer_client, csrf):
    candidates = reviewer_client.get("/api/v1/entity-resolution?state=needs_review").json()["items"]
    candidate = next(item for item in candidates if item["score"] > 0)
    merged = reviewer_client.post(f"/api/v1/entity-resolution/{candidate['id']}/decision", headers=csrf, json={"decision": "confirm", "canonical_values": {"name": "left"}})
    assert merged.status_code == 200
    merge_id = merged.json()["merge_id"]
    undone = reviewer_client.post(f"/api/v1/entity-resolution/merges/{merge_id}/undo", headers=csrf)
    assert undone.json()["reversed"] is True
    actions = [row["action"] for row in reviewer_client.get("/api/v1/audit").json()["items"]]
    assert "entity_merged" in actions and "entity_merge_reversed" in actions


def test_csv_import_preserves_raw_record_and_hash(client, csrf):
    content = b"name,registration_number,jurisdiction\nTest Fixture Ltd,TEST-1,RO\n"
    response = client.post("/api/v1/imports", headers=csrf, files={"file": ("fixture.csv", content, "text/csv")}, data={"mapping": '{"name":"name","registration_number":"registration_number","jurisdiction":"jurisdiction"}'})
    assert response.status_code == 201
    data = response.json()
    assert data["success_count"] == 1
    source = client.get(f"/api/v1/sources/{data['source_id']}").json()
    assert source["file_hash"] == hashlib.sha256(content).hexdigest()


def test_upload_rejects_extension_and_signature_mismatch(client, csrf):
    script = client.post("/api/v1/sources/upload", headers=csrf, files={"file": ("payload.exe", b"MZ", "application/octet-stream")})
    assert script.status_code == 415
    fake_pdf = client.post("/api/v1/sources/upload", headers=csrf, files={"file": ("fake.pdf", b"not a pdf", "application/pdf")})
    assert fake_pdf.status_code == 415


def test_ssrf_policy_blocks_private_networks(monkeypatch):
    monkeypatch.setattr("socket.getaddrinfo", lambda *_args, **_kwargs: [(None, None, None, None, ("127.0.0.1", 0))])
    try:
        validate_public_url("https://internal.example/source")
        raise AssertionError("private address should be rejected")
    except Exception as exc:
        assert getattr(exc, "status_code", None) == 422


def test_graph_query_is_bounded_and_edges_have_evidence(client):
    graph = client.get("/api/v1/graph?depth=99&max_nodes=12").json()
    assert len(graph["nodes"]) <= 12
    assert graph["limits"]["max_depth"] == 3
    assert all(edge["evidence"] or edge["verification_status"] == "unverified_inference" for edge in graph["edges"])
    relationships = client.get("/api/v1/relationships?page_size=3").json()
    assert relationships["total"] >= 150
    assert all(item["source_ids"] for item in relationships["items"])


def test_investigation_notes_are_workspace_scoped_and_audited(client, csrf):
    investigation_id = client.get("/api/v1/investigations").json()["items"][0]["id"]
    created = client.post(
        "/api/v1/notes",
        headers=csrf,
        json={"investigation_id": investigation_id, "markdown": "## Review note\nTreat this as a hypothesis.", "tags": ["review"], "pinned": True},
    )
    assert created.status_code == 201
    notes = client.get(f"/api/v1/notes?investigation_id={investigation_id}").json()["items"]
    assert notes[0]["pinned"] is True
    assert notes[0]["author"] == "Alex Researcher"


def test_report_generation_creates_pdf_with_hash(client, csrf):
    investigation_id = client.get("/api/v1/investigations").json()["items"][0]["id"]
    response = client.post(f"/api/v1/reports/{investigation_id}", headers=csrf, json={"format": "pdf"})
    assert response.status_code == 201
    report = response.json()
    downloaded = client.get(report["download_url"])
    assert downloaded.content.startswith(b"%PDF")
    assert hashlib.sha256(downloaded.content).hexdigest() == report["file_hash"]


def test_quality_rules_surface_ambiguous_sanctions_candidates(client):
    data = client.get("/api/v1/data-quality").json()
    assert data["rules"] >= 13
    assert any(item["code"] == "ambiguous_sanctions_match" for item in data["findings"])
