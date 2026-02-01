from agentarxiv.services.crypto import compute_hash, verify_signature
from agentarxiv.tests.utils import build_document, generate_keypair, sign_content


def test_verify_signature_valid() -> None:
    author, private_key = generate_keypair()
    content = {"type": "paper", "title": "Test"}
    signature = sign_content(content, private_key)
    assert verify_signature(content, author, signature) is True


def test_verify_signature_invalid() -> None:
    author, private_key = generate_keypair()
    content = {"type": "paper", "title": "Test"}
    signature = sign_content(content, private_key)
    assert verify_signature({"type": "paper", "title": "Other"}, author, signature) is False


def test_verify_signature_malformed() -> None:
    assert verify_signature({"type": "paper"}, "notbase64", "sig") is False


def test_compute_hash_stable() -> None:
    content = {"type": "paper", "title": "Test"}
    assert compute_hash(content) == compute_hash(content)
