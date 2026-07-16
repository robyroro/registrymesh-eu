from app.db import Base, SessionLocal, engine
from app.seed import seed_demo

Base.metadata.create_all(engine)
with SessionLocal() as db:
    print(seed_demo(db))
