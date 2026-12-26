from fastapi.testclient import TestClient

from main import app


def test_mock_provider_drafts_no_steps():
    """Without a real model the endpoint returns nothing instead of inventing a solution."""
    res = TestClient(app).post("/worker/draft-walkthrough", json={"latex": "x = 1"})
    assert res.status_code == 200
    assert res.json() == {"steps": [], "provider": "mock"}
