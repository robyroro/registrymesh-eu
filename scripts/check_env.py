import os
import sys

required = ["DATABASE_URL", "SESSION_SECRET", "ALLOWED_ORIGINS"]
missing = [name for name in required if not os.getenv(name)]
if os.getenv("REGISTRYMESH_ENV") == "production" and missing:
    print("Missing production variables: " + ", ".join(missing))
    sys.exit(1)
if os.getenv("REGISTRYMESH_ENV") == "production" and len(os.getenv("SESSION_SECRET", "")) < 32:
    print("SESSION_SECRET must contain at least 32 characters")
    sys.exit(1)
print("RegistryMesh EU environment is valid")
