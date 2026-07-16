import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(ROOT / "apps" / "api"))
sys.path.insert(0, str(ROOT / "packages" / "entity-resolution"))

import pytest
from fastapi.testclient import TestClient

from app.db import Base, SessionLocal, engine
from app.main import app
from app.seed import seed_demo


@pytest.fixture(scope="session", autouse=True)
def seeded_database():
    Base.metadata.drop_all(engine)
    Base.metadata.create_all(engine)
    with SessionLocal() as db:
        seed_demo(db)
    yield


@pytest.fixture
def client():
    with TestClient(app) as value:
        response = value.post("/api/v1/auth/login", json={"email": "demo@registrymesh.local", "password": "DemoAccess!2026"})
        assert response.status_code == 200
        yield value


@pytest.fixture
def reviewer_client():
    with TestClient(app) as value:
        response = value.post("/api/v1/auth/login", json={"email": "reviewer@registrymesh.local", "password": "ReviewAccess!2026"})
        assert response.status_code == 200
        yield value


@pytest.fixture
def viewer_client():
    with TestClient(app) as value:
        response = value.post("/api/v1/auth/login", json={"email": "viewer@registrymesh.local", "password": "ViewerAccess!2026"})
        assert response.status_code == 200
        yield value


@pytest.fixture
def csrf():
    return {"X-RegistryMesh-Request": "1"}
