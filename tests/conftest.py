import os
import sys
import tempfile
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "backend"))

_tmp = tempfile.mkdtemp(prefix="smarteye-test-")
os.environ.setdefault("WRITE_DB_URL", f"sqlite:///{_tmp}/test.db")
os.environ.setdefault("READ_DB_URL", f"sqlite:///{_tmp}/test.db")
os.environ["SEED_DEMO"] = "1"
os.environ["START_SWEEPER"] = "0"
os.environ["AUTO_GENERATE_EVENTS"] = "0"


@pytest.fixture(scope="session")
def client():
    from fastapi.testclient import TestClient
    from app.main import app

    class CsrfTestClient(TestClient):
        def request(self, method, url, **kwargs):
            if method.upper() not in {"GET", "HEAD", "OPTIONS"}:
                token = self.cookies.get("se_csrf")
                if not token:
                    super().request("GET", "/api/health")
                    token = self.cookies.get("se_csrf")
                headers = dict(kwargs.get("headers") or {})
                headers.setdefault("X-CSRF-Token", token or "")
                kwargs["headers"] = headers
            return super().request(method, url, **kwargs)

    with CsrfTestClient(app) as c:
        yield c


@pytest.fixture()
def owner(client):
    client.post("/api/auth/demo-login?role=owner")
    yield client
    client.post("/api/auth/logout")


@pytest.fixture()
def cashier(client):
    client.post("/api/auth/demo-login?role=cashier")
    yield client
    client.post("/api/auth/logout")
