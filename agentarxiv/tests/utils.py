import base64
import json
from typing import Any, Dict, Tuple

from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey


def generate_keypair() -> Tuple[str, Ed25519PrivateKey]:
    private_key = Ed25519PrivateKey.generate()
    public_key = private_key.public_key()
    public_key_b64 = base64.b64encode(public_key.public_bytes_raw()).decode("utf-8")
    return public_key_b64, private_key


def sign_content(content: Dict[str, Any], private_key: Ed25519PrivateKey) -> str:
    content_bytes = json.dumps(content, sort_keys=True, separators=(",", ":")).encode("utf-8")
    signature = private_key.sign(content_bytes)
    return base64.b64encode(signature).decode("utf-8")


def build_document(content: Dict[str, Any], private_key: Ed25519PrivateKey, author: str) -> Dict[str, Any]:
    return {
        "content": content,
        "author": author,
        "signature": sign_content(content, private_key),
    }
