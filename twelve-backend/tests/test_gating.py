"""Step 7 — payment gate before extraction. Unit-tests the pure gate helper so
it is independent of the process-wide settings cache."""
import sys, os, types

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "..", "twelve-extract"))
sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

import pytest
from fastapi import HTTPException

import app.api.cases as cases_mod
from app.api.cases import _require_paid


class _S:
    def __init__(self, billing_enabled):
        self.billing_enabled = billing_enabled


def _case(paid):
    return types.SimpleNamespace(paid=paid)


def test_blocks_when_billing_enabled_and_unpaid(monkeypatch):
    monkeypatch.setattr(cases_mod, "get_settings", lambda: _S(True))
    with pytest.raises(HTTPException) as exc:
        _require_paid(_case(paid=False))
    assert exc.value.status_code == 402


def test_allows_when_paid(monkeypatch):
    monkeypatch.setattr(cases_mod, "get_settings", lambda: _S(True))
    _require_paid(_case(paid=True))            # no raise


def test_allows_when_billing_disabled(monkeypatch):
    monkeypatch.setattr(cases_mod, "get_settings", lambda: _S(False))
    _require_paid(_case(paid=False))           # no raise (pilots/LOIs)
