from app.db import Base, engine

Base.metadata.drop_all(engine)
Base.metadata.create_all(engine)
print("RegistryMesh EU database reset")
