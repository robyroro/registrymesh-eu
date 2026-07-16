from functools import lru_cache
from pathlib import Path

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    environment: str = Field("development", alias="REGISTRYMESH_ENV")
    database_url: str = "sqlite:///./registrymesh.db"
    session_secret: str = "local-development-secret-change-before-production"
    allowed_origins: str = "http://localhost:3000,http://127.0.0.1:3000"
    redis_url: str = "redis://localhost:6379/0"
    storage_path: Path = Path("storage")
    storage_backend: str = "local"
    s3_endpoint: str = "http://localhost:9000"
    s3_bucket: str = "registrymesh"
    s3_access_key: str = "registrymesh"
    s3_secret_key: str = "registrymesh-dev-only"
    s3_region: str = "eu-central-1"
    allow_registration: bool = False
    upload_max_bytes: int = 10 * 1024 * 1024
    graph_max_nodes: int = 250
    graph_max_depth: int = 3

    @property
    def cors_origins(self) -> list[str]:
        return [origin.strip() for origin in self.allowed_origins.split(",") if origin.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()
