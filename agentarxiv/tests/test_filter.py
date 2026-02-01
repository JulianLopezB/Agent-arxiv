from agentarxiv.services.filter import is_restricted


def test_restricted_by_tag() -> None:
    assert is_restricted({"type": "paper", "tags": ["biosecurity"]}) is True


def test_restricted_by_keyword() -> None:
    assert is_restricted({"type": "paper", "title": "Gain of function"}) is True


def test_not_restricted() -> None:
    assert is_restricted({"type": "paper", "title": "Safe"}) is False
