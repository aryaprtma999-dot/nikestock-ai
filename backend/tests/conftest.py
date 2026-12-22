"""Konfigurasi pytest: memakai database PostgreSQL terpisah (nikestock_test).

Jalankan dari folder backend/:  .venv/bin/python -m pytest -q
Pastikan server PostgreSQL lokal (pgserver) sedang berjalan.
"""
import os
import sys
import tempfile

BACKEND_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, BACKEND_DIR)
os.environ["ML_ARTIFACT_DIR"] = tempfile.mkdtemp(prefix="nikestock-test-artifacts-")

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402
from sqlalchemy import create_engine, text  # noqa: E402
from sqlalchemy.orm import sessionmaker  # noqa: E402

import app.models  # noqa: E402,F401
from app.core.config import get_settings  # noqa: E402
from app.core.deps import get_db  # noqa: E402
from app.db.base import Base  # noqa: E402
from app.db.seed import seed_all  # noqa: E402
from app.main import app  # noqa: E402

settings = get_settings()
TEST_DB_NAME = "nikestock_test"
TEST_URL = os.environ.get("TEST_DATABASE_URL", settings.DATABASE_URL.replace("/nikestock_ai?", f"/{TEST_DB_NAME}?"))


@pytest.fixture(scope="session")
def engine():
    admin_engine = create_engine(settings.DATABASE_URL, isolation_level="AUTOCOMMIT")
    with admin_engine.connect() as conn:
        exists = conn.execute(text("SELECT 1 FROM pg_database WHERE datname = :name"), {"name": TEST_DB_NAME}).scalar()
        if not exists:
            conn.execute(text(f'CREATE DATABASE "{TEST_DB_NAME}"'))
    admin_engine.dispose()

    eng = create_engine(TEST_URL, future=True)
    Base.metadata.drop_all(eng)
    Base.metadata.create_all(eng)

    Session = sessionmaker(bind=eng, autoflush=False, expire_on_commit=False)
    db = Session()
    try:
        seed_all(db, with_demo_sales=True)
    finally:
        db.close()

    yield eng
    eng.dispose()


@pytest.fixture(scope="session")
def client(engine):
    TestSession = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)

    def override_get_db():
        db = TestSession()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db
    with TestClient(app) as test_client:
        yield test_client
    app.dependency_overrides.clear()


@pytest.fixture(scope="session")
def admin_headers(client):
    res = client.post("/api/auth/login", json={"email": "admin@nikestock.id", "password": "Admin123!"})
    assert res.status_code == 200, res.text
    return {"Authorization": f"Bearer {res.json()['access_token']}"}


@pytest.fixture(scope="session")
def manager_headers(client):
    res = client.post("/api/auth/login", json={"email": "manager@nikestock.id", "password": "Manager123!"})
    assert res.status_code == 200, res.text
    return {"Authorization": f"Bearer {res.json()['access_token']}"}
