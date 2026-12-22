import os
from functools import lru_cache
from typing import List

from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

BASE_DIR = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
DEFAULT_PG_DIR = os.path.expanduser("~/.local/share/nikestock-pgdata")


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=os.path.join(BASE_DIR, ".env"), extra="ignore")

    DATABASE_URL: str = f"postgresql+psycopg2://postgres@/nikestock_ai?host={DEFAULT_PG_DIR}"
    JWT_SECRET: str = "dev-secret-change-me"
    JWT_ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 480
    CORS_ORIGINS: str = "http://localhost:5173,http://127.0.0.1:5173"
    ML_ARTIFACT_DIR: str = "app/ml/artifacts"
    SEED_DEMO_DATA: bool = True

    @field_validator("DATABASE_URL")
    @classmethod
    def _normalize_database_url(cls, value: str) -> str:
        """Hosting cloud (Render/Neon/Supabase) sering memberi URL berawalan postgres:// atau postgresql://."""
        value = value.strip()
        if value.startswith("postgres://"):
            return "postgresql+psycopg2://" + value[len("postgres://"):]
        if value.startswith("postgresql://"):
            return "postgresql+psycopg2://" + value[len("postgresql://"):]
        return value

    @property
    def cors_origin_list(self) -> List[str]:
        return [o.strip() for o in self.CORS_ORIGINS.split(",") if o.strip()]

    @property
    def artifact_dir(self) -> str:
        if os.path.isabs(self.ML_ARTIFACT_DIR):
            return self.ML_ARTIFACT_DIR
        return os.path.join(BASE_DIR, self.ML_ARTIFACT_DIR)


@lru_cache
def get_settings() -> Settings:
    return Settings()
