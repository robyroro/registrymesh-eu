import hashlib
from datetime import datetime, timedelta, timezone

from sqlalchemy import select
from sqlalchemy.orm import Session

from registrymesh_er import score_entities

from .models import (
    AuditEvent, Entity, EvidenceItem, ImportRun, Investigation, Membership, Note, RawRecord,
    Relationship, ResolutionCandidate, SourceDocument, User, Workspace,
)
from .normalization import normalize_company_name, normalize_person_name
from .security import hash_password


COUNTRIES = ["RO", "DE", "NL", "FR", "PL", "SE", "FI", "CZ", "HU", "EE"]
COMPANY_ROOTS = ["Northstar Civic", "Blue Danube Systems", "Cedar Bridge", "Meridian Public", "Glasswing Analytics", "Atlas Municipal", "Copper Finch", "Lumen Works", "Cobalt Orchard", "Silver Reed", "Amber Circuit", "Harborline", "Verdant Ledger", "Aster Procurement", "Juniper Rail", "Caldera Digital", "Mosaic Harbor", "Nimbus Infrastructure", "Orion Archive", "Willow Metric", "Beacon Textile", "Pinecone Energy", "Riverstone Labs", "Saffron Transit", "Vela Research", "Crescent Foundry", "Acorn Civic", "Polar Library", "Ember Logistics", "Quiet Quay", "Kestrel Mapping", "Marble Signal", "Fjordline", "Sunlit Commons", "Maple Standard", "Tandem Public", "Nova Strand", "Delta Lantern", "Helix Square", "Iris Avenue"]
OFFICERS = ["Mara Ionescu", "Emil Sandu", "Anika Vogel", "Jonas Berg", "Sofia Marin", "Tomasz Nowak", "Elena Pop", "Lucie Bernard", "Petra Kovacs", "Mikkel Lund", "Ioana Dobre", "Felix Hartmann", "Alina Stoica", "Hugo Martin", "Klara Novak", "Erik Olsen", "Nora Petrescu", "Lars Lind", "Maja Kowalska", "Victor Radu", "Ada Pavel", "Theo Jansen", "Sara Niemi", "David Horak", "Ilinca Tudor", "Matei Enache", "Freja Holm"]


def seed_demo(db: Session) -> dict:
    existing = db.scalar(select(Workspace).where(Workspace.slug == "demo-research"))
    if existing:
        return {"workspace_id": existing.id, "seeded": False}
    now = datetime.now(timezone.utc)
    workspace = Workspace(name="RegistryMesh Demo Lab", slug="demo-research")
    owner = User(email="demo@registrymesh.local", display_name="Alex Researcher", password_hash=hash_password("DemoAccess!2026"))
    reviewer = User(email="reviewer@registrymesh.local", display_name="Ruxandra Reviewer", password_hash=hash_password("ReviewAccess!2026"))
    viewer = User(email="viewer@registrymesh.local", display_name="Vlad Viewer", password_hash=hash_password("ViewerAccess!2026"), locale="ro")
    db.add_all([workspace, owner, reviewer, viewer]); db.flush()
    db.add_all([Membership(workspace_id=workspace.id, user_id=owner.id, role="owner"), Membership(workspace_id=workspace.id, user_id=reviewer.id, role="reviewer"), Membership(workspace_id=workspace.id, user_id=viewer.id, role="viewer")])

    sources = []
    for i in range(80):
        country = COUNTRIES[i % len(COUNTRIES)]
        digest = hashlib.sha256(f"synthetic-source-{i}".encode()).hexdigest()
        sources.append(SourceDocument(workspace_id=workspace.id, title=f"Synthetic {country} public-business record {i + 1:03d}", url=f"https://example.invalid/synthetic/{country.lower()}/{i + 1}", publisher=f"RegistryMesh {country} Fixture Publisher", jurisdiction=country, accessed_at=now - timedelta(days=i % 18), published_at=now - timedelta(days=30 + i), file_hash=digest, raw_metadata={"synthetic": True, "fixture_version": "2026.1", "record": i + 1}))
    db.add_all(sources); db.flush()

    addresses = []
    for i in range(32):
        country = COUNTRIES[i % len(COUNTRIES)]
        name = f"{10 + i} Research Avenue, Demo City {i % 8 + 1}, {country}"
        addresses.append(Entity(workspace_id=workspace.id, entity_type="address", name=name, normalized_name=name.lower(), jurisdiction=country, attributes={"locality": f"Demo City {i % 8 + 1}", "postal_code": f"{10000 + i}", "street": "Research Avenue", "building_number": str(10 + i)}, source_ids=[sources[i].id], last_verified_at=now))
    db.add_all(addresses); db.flush()

    companies = []
    forms = ["SRL", "GmbH", "BV", "SAS", "Sp. z o.o.", "AB", "Oy", "s.r.o.", "Kft.", "OÜ"]
    for i, root in enumerate(COMPANY_ROOTS):
        country = COUNTRIES[i % len(COUNTRIES)]
        name = f"{root} {forms[i % len(forms)]}"
        companies.append(Entity(workspace_id=workspace.id, entity_type="company", name=name, normalized_name=normalize_company_name(name), jurisdiction=country, confidence=0.98 if i % 7 else 0.83, review_state="verified", status="active" if i % 9 else "dissolved", identifiers={"registration_number": f"{country}-{2020000 + i}", "vat": f"{country}{70000000 + i}", "lei": f"SYNTHEU{i:014d}"}, aliases=[root] if i % 5 == 0 else [], attributes={"legal_form": forms[i % len(forms)], "incorporation_date": f"20{10 + i % 13}-0{1 + i % 9}-15", "website_domain": f"{root.lower().replace(' ', '')}.example", "industry_codes": [f"{6200 + i % 20}"]}, source_ids=[sources[(i + 10) % 80].id], last_verified_at=now - timedelta(days=i % 12)))
    # Two deliberate duplicates remain separate pending human review.
    companies += [
        Entity(workspace_id=workspace.id, entity_type="company", name="North Star Civic S.R.L.", normalized_name="north star civic", jurisdiction="RO", confidence=0.71, review_state="needs_review", identifiers={"registration_number": "RO-2020000", "vat": "RO70000000"}, attributes={"legal_form": "SRL", "incorporation_date": "2010-01-15", "address": addresses[0].normalized_name}, source_ids=[sources[70].id]),
        Entity(workspace_id=workspace.id, entity_type="company", name="Atlas Municipal Services SA", normalized_name="atlas municipal services", jurisdiction="DE", confidence=0.64, review_state="needs_review", identifiers={"registration_number": "DE-CONFLICT-77"}, attributes={"legal_form": "SA", "incorporation_date": "2022-04-04"}, source_ids=[sources[71].id]),
    ]
    db.add_all(companies); db.flush()

    people = []
    for i, name in enumerate(OFFICERS):
        country = COUNTRIES[i % len(COUNTRIES)]
        people.append(Entity(workspace_id=workspace.id, entity_type="person", name=name, normalized_name=normalize_person_name(name), jurisdiction=country, confidence=0.92, review_state="verified", attributes={"role": "Public-record officer", "public_business_record_only": True}, source_ids=[sources[(i + 20) % 80].id], last_verified_at=now))
    db.add_all(people); db.flush()

    authorities = [Entity(workspace_id=workspace.id, entity_type="authority", name=f"Synthetic {COUNTRIES[i]} Public Works Authority", normalized_name=f"synthetic {COUNTRIES[i].lower()} public works authority", jurisdiction=COUNTRIES[i], attributes={"government_body": True}, source_ids=[sources[50 + i].id]) for i in range(6)]
    db.add_all(authorities); db.flush()

    notices = []
    for i in range(20):
        country = COUNTRIES[i % len(COUNTRIES)]
        notices.append(Entity(workspace_id=workspace.id, entity_type="procurement", name=f"Sustainable records infrastructure — Lot {i + 1:02d}", normalized_name=f"sustainable records infrastructure lot {i + 1}", jurisdiction=country, attributes={"notice_id": f"RM-TED-{2025 + i % 2}-{1000 + i}", "procedure_type": "open", "publication_date": f"2025-{1 + i % 9:02d}-10", "award_date": f"2025-{2 + i % 9:02d}-20", "value": 125000 + i * 23750, "currency": "EUR", "cpv_codes": ["72320000"], "status": "awarded"}, source_ids=[sources[(i + 40) % 80].id]))
    db.add_all(notices); db.flush()

    grants = [Entity(workspace_id=workspace.id, entity_type="grant", name=f"Open Data Resilience Grant {i + 1:02d}", normalized_name=f"open data resilience grant {i + 1}", jurisdiction=COUNTRIES[i % 10], attributes={"grant_id": f"RM-GRANT-2025-{i + 1:03d}", "program": "Synthetic Civic Data Programme", "amount": 80000 + i * 17500, "currency": "EUR", "award_date": f"2025-{i % 9 + 1:02d}-05", "project_period": "18 months"}, source_ids=[sources[55 + i].id]) for i in range(10)]
    trademarks = [Entity(workspace_id=workspace.id, entity_type="trademark", name=f"MESHMARK {i + 1}", normalized_name=f"meshmark {i + 1}", jurisdiction="EU", attributes={"registration_number": f"EU-SYN-{99000 + i}", "classes": [9, 35, 42], "filing_date": f"2024-{i % 9 + 1:02d}-12", "status": "registered"}, source_ids=[sources[65 + i].id]) for i in range(10)]
    sanctions = [Entity(workspace_id=workspace.id, entity_type="sanction", name=f"Sanctions-list name candidate {i + 1}", normalized_name=f"sanctions list name candidate {i + 1}", jurisdiction="EU", confidence=0.45, review_state="unverified_inference", attributes={"source_list": "Synthetic sanctions fixture — not a real designation", "program": "Matching QA only", "listing_date": "2025-01-01", "status": "synthetic candidate"}, source_ids=[sources[74 + i].id]) for i in range(6)]
    db.add_all(grants + trademarks + sanctions); db.flush()

    def rel(a, b, kind, source, status="verified", confidence=0.96, method="imported", explanation="Fixture record explicitly links these public-business records"):
        return Relationship(workspace_id=workspace.id, from_entity_id=a.id, to_entity_id=b.id, relationship_type=kind, source_ids=[source.id], verification_status=status, confidence=confidence, creation_method=method, explanation=explanation, created_by=owner.id, reviewed_by=reviewer.id if status == "verified" else None, reviewed_at=now if status == "verified" else None)

    relationships = []
    for i, company in enumerate(companies[:40]):
        relationships.append(rel(company, addresses[i % 16], "REGISTERED_AT", sources[(i + 10) % 80]))
        relationships.append(rel(people[i % len(people)], company, "OFFICER_OF", sources[(i + 20) % 80]))
        if i < 20:
            relationships.append(rel(people[(i + 7) % len(people)], company, "OFFICER_OF", sources[(i + 21) % 80]))
        if i >= 4 and i % 3 == 0:
            relationships.append(rel(company, companies[i % 4], "SUBSIDIARY_OF", sources[(i + 30) % 80]))
    for i, notice in enumerate(notices):
        relationships += [rel(authorities[i % 6], notice, "ISSUED", sources[(i + 40) % 80]), rel(companies[(i * 3) % 40], notice, "WON_CONTRACT", sources[(i + 40) % 80])]
    for i, grant in enumerate(grants):
        relationships += [rel(authorities[i % 6], grant, "AWARDED", sources[55 + i]), rel(companies[(i * 4 + 2) % 40], grant, "RECEIVED", sources[55 + i])]
    for i, mark in enumerate(trademarks):
        relationships.append(rel(companies[(i * 3 + 1) % 40], mark, "OWNS", sources[65 + i]))
    for i in range(24):
        relationships.append(rel(companies[i], companies[(i + 8) % 40], "SHARES_ADDRESS_WITH", sources[(i + 10) % 80], "human_confirmed", 0.88, "rules-based", "Both registry fixtures cite the same normalized registered address; this does not by itself prove common control"))
    for i, sanction in enumerate(sanctions):
        relationships.append(rel(companies[(i * 5) % 40], sanction, "POSSIBLE_NAME_MATCH", sources[74 + i], "unverified_inference", 0.42 + i * 0.03, "fuzzy match", "Name-only sanctions candidate for review; no designation is asserted"))
    db.add_all(relationships); db.flush()

    investigations = [
        Investigation(workspace_id=workspace.id, title="Shared Address Network", description="Review clusters of synthetic companies registered at the same public-business address.", status="active", tags=["addresses", "corporate-network"], questions=["Which entities cite the same registered address?", "Are the links current or historical?"], scope="Synthetic public company-registry fixtures across ten EU jurisdictions.", owner_id=owner.id),
        Investigation(workspace_id=workspace.id, title="Procurement Relationships", description="Trace synthetic notices from issuing authorities to awarded suppliers.", status="under_review", tags=["procurement", "awards"], questions=["Which suppliers received multiple awards?"], scope="Twenty synthetic procurement notices and their source-backed awards.", owner_id=owner.id),
        Investigation(workspace_id=workspace.id, title="Entity Resolution Review", description="Evaluate intentional duplicates and conflicts without automatic accusations.", status="draft", tags=["resolution", "qa"], questions=["Which suggested matches have decisive identifiers?"], scope="Deliberately ambiguous synthetic records for human-review QA.", owner_id=reviewer.id),
    ]
    db.add_all(investigations); db.flush()
    evidence = [EvidenceItem(workspace_id=workspace.id, investigation_id=investigations[0].id, title="Shared registered address cluster", description="Three company records cite the same synthetic address.", source_document_id=sources[10].id, excerpt="Registered office: 10 Research Avenue, Demo City 1, RO.", entity_ids=[companies[0].id, addresses[0].id], relationship_ids=[relationships[0].id], investigator_note="Verify effective dates before drawing conclusions.", review_status="reviewed", tags=["address", "verified"], created_by=owner.id), EvidenceItem(workspace_id=workspace.id, investigation_id=investigations[1].id, title="Award notice RM-TED-2025-1000", source_document_id=sources[40].id, excerpt="The synthetic notice records a fixture supplier and authority.", entity_ids=[companies[0].id, notices[0].id], relationship_ids=[], review_status="reviewed", tags=["procurement"], created_by=owner.id)]
    db.add_all(evidence)
    db.add(Note(workspace_id=workspace.id, investigation_id=investigations[0].id, markdown="## Review note\nShared addresses are a research lead, not proof of coordination. See source citation.", mentions=[companies[0].id, addresses[0].id], tags=["methodology"], pinned=True, author_id=owner.id))

    candidate_pairs = [(companies[0], companies[40]), (companies[5], companies[41]), (companies[12], companies[22])]
    for index, (left, right) in enumerate(candidate_pairs):
        result = score_entities({"normalized_name": left.normalized_name, "jurisdiction": left.jurisdiction, "identifiers": left.identifiers, "attributes": left.attributes}, {"normalized_name": right.normalized_name, "jurisdiction": right.jurisdiction, "identifiers": right.identifiers, "attributes": right.attributes})
        state = "needs_review" if index < 2 else "rejected"
        db.add(ResolutionCandidate(workspace_id=workspace.id, left_entity_id=left.id, right_entity_id=right.id, score=result["score"], signals=result["signals"], conflicts=result["conflicts"], explanation="Transparent weighted comparison; legal-form removal alone is never decisive.", source_ids=list({*left.source_ids, *right.source_ids}), state=state, reviewer_id=reviewer.id if state == "rejected" else None, reviewed_at=now if state == "rejected" else None))

    for i, connector in enumerate(["company-registry-fixture", "procurement-fixture", "grants-fixture", "sanctions-fixture"]):
        run = ImportRun(workspace_id=workspace.id, connector_id=connector, status="complete", requested_parameters={"fixture": True}, record_count=20 + i * 5, success_count=20 + i * 5, warning_count=1 if i == 3 else 0, summary={"created_entities": 20 + i * 5, "candidate_matches": 3 if i in (0, 3) else 0, "source_documents": 20 + i * 5}, ended_at=now - timedelta(hours=i * 6 + 1), started_at=now - timedelta(hours=i * 6 + 2))
        db.add(run); db.flush()
        db.add(RawRecord(workspace_id=workspace.id, import_run_id=run.id, source_document_id=sources[i].id, raw_payload={"synthetic": True, "connector": connector, "preserved": True}))
    db.add(AuditEvent(workspace_id=workspace.id, actor_id=owner.id, action="demo_seeded", resource_type="workspace", resource_id=workspace.id, details={"synthetic": True, "entities": len(addresses + companies + people + authorities + notices + grants + trademarks + sanctions), "relationships": len(relationships)}))
    db.commit()
    return {"workspace_id": workspace.id, "seeded": True, "entities": len(addresses + companies + people + authorities + notices + grants + trademarks + sanctions), "relationships": len(relationships), "sources": len(sources)}
