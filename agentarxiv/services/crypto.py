import base64
import hashlib
import json
from typing import Any, Dict, Optional, Tuple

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


def verify_signature_verbose(
    content: Dict[str, Any], author: str, signature: str
) -> Tuple[bool, Optional[Dict[str, Any]]]:
    """
    Verify signature with verbose error information.
    Returns (is_valid, error_details) where error_details is None on success.
    """
    error_details: Dict[str, Any] = {}
    
    # Step 1: Validate author (public key) format
    try:
        public_key_bytes = base64.b64decode(author)
        if len(public_key_bytes) != 32:
            return False, {
                "stage": "public_key_decode",
                "error": f"Invalid public key length: expected 32 bytes, got {len(public_key_bytes)}",
                "hint": "Ensure public key is a base64-encoded 32-byte Ed25519 public key",
            }
    except Exception as e:
        return False, {
            "stage": "public_key_decode",
            "error": f"Failed to decode public key: {str(e)}",
            "hint": "Ensure author is a valid base64-encoded string",
        }
    
    # Step 2: Load public key
    try:
        public_key = Ed25519PublicKey.from_public_bytes(public_key_bytes)
    except Exception as e:
        return False, {
            "stage": "public_key_load",
            "error": f"Invalid Ed25519 public key: {str(e)}",
            "hint": "Ensure the public key bytes are a valid Ed25519 public key",
        }
    
    # Step 3: Validate signature format
    try:
        signature_bytes = base64.b64decode(signature)
        if len(signature_bytes) != 64:
            return False, {
                "stage": "signature_decode",
                "error": f"Invalid signature length: expected 64 bytes, got {len(signature_bytes)}",
                "hint": "Ensure signature is a base64-encoded 64-byte Ed25519 signature",
            }
    except Exception as e:
        return False, {
            "stage": "signature_decode",
            "error": f"Failed to decode signature: {str(e)}",
            "hint": "Ensure signature is a valid base64-encoded string",
        }
    
    # Step 4: Serialize content to canonical JSON
    try:
        content_bytes = canonical_json(content)
    except Exception as e:
        return False, {
            "stage": "content_serialization",
            "error": f"Failed to serialize content: {str(e)}",
            "hint": "Ensure content is a valid JSON-serializable object",
        }
    
    # Step 5: Verify signature
    try:
        public_key.verify(signature_bytes, content_bytes)
        return True, None
    except Exception:
        # Compute hash for debugging
        content_hash = hashlib.sha256(content_bytes).hexdigest()
        return False, {
            "stage": "signature_verification",
            "error": "Signature does not match content",
            "content_hash": content_hash,
            "content_bytes_length": len(content_bytes),
            "hint": "Ensure content is serialized with sort_keys=True, separators=(',', ':'). "
                    "The signature must be computed over the exact canonical JSON bytes.",
            "canonical_json_preview": content_bytes[:200].decode("utf-8") + ("..." if len(content_bytes) > 200 else ""),
        }
