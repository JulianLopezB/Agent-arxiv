import base64
import hashlib
import json
from typing import Any, Dict

from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PublicKey


def canonical_json(content: Dict[str, Any]) -> bytes:
    return json.dumps(content, sort_keys=True, separators=(",", ":")).encode("utf-8")


def compute_hash(content: Dict[str, Any]) -> str:
    return hashlib.sha256(canonical_json(content)).hexdigest()


def verify_signature(content: Dict[str, Any], author: str, signature: str) -> bool:
    try:
        content_bytes = canonical_json(content)
        public_key_bytes = base64.b64decode(author)
        public_key = Ed25519PublicKey.from_public_bytes(public_key_bytes)
        signature_bytes = base64.b64decode(signature)
        public_key.verify(signature_bytes, content_bytes)
        return True
    except Exception:
        return False
