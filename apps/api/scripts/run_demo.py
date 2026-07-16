import sys
import os
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(ROOT / "apps" / "api"))
sys.path.insert(0, str(ROOT / "packages" / "entity-resolution"))

import uvicorn

from app.db import Base, SessionLocal, engine
from app.seed import seed_demo

if os.getenv("REGISTRYMESH_RESET_DEMO") == "1":
    Base.metadata.drop_all(engine)
Base.metadata.create_all(engine)
with SessionLocal() as db:
    seed_demo(db)

uvicorn.run("app.main:app", host="127.0.0.1", port=int(os.getenv("REGISTRYMESH_PORT", "8000")), log_level="warning")
