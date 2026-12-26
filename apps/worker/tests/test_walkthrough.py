import json

from fastapi.testclient import TestClient

from main import app
from services.vision import _escape_latex_backslashes


def test_mock_provider_drafts_no_steps():
    """Without a real model the endpoint returns nothing instead of inventing a solution."""
    res = TestClient(app).post("/worker/draft-walkthrough", json={"latex": "x = 1"})
    assert res.status_code == 200
    assert res.json() == {"steps": [], "provider": "mock"}


def test_single_backslash_latex_in_model_json_survives():
    """Real replies mix unescaped and escaped LaTeX; both must come out as the same commands."""
    reply = r'''{"latex": "\int_0^1 \frac{a}{b} \times x \,dx", "ok": "\\beta", "q": "say \"hi\""}'''
    parsed = json.loads(_escape_latex_backslashes(reply))
    assert parsed == {"latex": r"\int_0^1 \frac{a}{b} \times x \,dx", "ok": r"\beta", "q": 'say "hi"'}
