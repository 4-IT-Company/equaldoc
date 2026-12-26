"""Shared-token authentication on /worker/* (WORKER_API_TOKEN)."""

import pytest
from fastapi.testclient import TestClient

import main
from main import app

client = TestClient(app)
TOKEN = "test-token-123"

PROTECTED = [
    ("get", "/worker/auth-check", {}),
    ("post", "/worker/retry-formula", {"json": {"failed_latex": "\\frac{1}{", "temml_error": "x"}}),
    ("post", "/worker/inspect", {"data": {"document_id": "d", "file_type": "pdf"}}),
    ("post", "/worker/extract-chart", {"data": {"document_id": "d", "slide_index": "1"}}),
    ("post", "/worker/draft-walkthrough", {"json": {"latex": "x = 1"}}),
]


@pytest.fixture
def auth_on(monkeypatch):
    monkeypatch.setattr(main.settings, "worker_api_token", TOKEN)


@pytest.mark.parametrize("method,path,kwargs", PROTECTED)
def test_protected_routes_reject_missing_token(auth_on, method, path, kwargs):
    resp = getattr(client, method)(path, **kwargs)
    assert resp.status_code == 401
    assert resp.headers.get("www-authenticate") == "Bearer"


@pytest.mark.parametrize(
    "header",
    [f"Bearer {TOKEN}x", f"Basic {TOKEN}", TOKEN, "Bearer ", f"bearer{TOKEN}"],
)
def test_wrong_token_rejected(auth_on, header):
    resp = client.get("/worker/auth-check", headers={"Authorization": header})
    assert resp.status_code == 401


def test_correct_token_accepted(auth_on):
    resp = client.get("/worker/auth-check", headers={"Authorization": f"Bearer {TOKEN}"})
    assert resp.status_code == 200
    assert resp.json() == {"authorized": True}
    # Scheme is case-insensitive.
    resp = client.get("/worker/auth-check", headers={"Authorization": f"bearer {TOKEN}"})
    assert resp.status_code == 200


def test_correct_token_reaches_route_logic(auth_on):
    resp = client.post(
        "/worker/retry-formula",
        json={"failed_latex": "\\frac{1}{", "temml_error": "x"},
        headers={"Authorization": f"Bearer {TOKEN}"},
    )
    assert resp.status_code == 200


def test_health_stays_public_and_reports_auth(auth_on):
    resp = client.get("/health")
    assert resp.status_code == 200
    assert resp.json()["auth_required"] is True


def test_no_token_configured_leaves_routes_open():
    assert client.get("/health").json()["auth_required"] is False
    assert client.get("/worker/auth-check").status_code == 200
