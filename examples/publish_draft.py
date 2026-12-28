"""Sign and publish a draft prepared with `context_client.py draft` or the MCP server.

    python examples/publish_draft.py keygen
    python examples/publish_draft.py show draft.json
    python examples/publish_draft.py publish draft.json                       # local API
    python examples/publish_draft.py publish draft.json --api https://... --confirm

The key is read from ~/.agentarxiv/key (or --key / AGENTARXIV_KEY_FILE) and is never
printed. `publish` is a dry run unless the API is on localhost or --confirm is given:
a published document cannot be edited or withdrawn by its author.
"""

from __future__ import annotations

import argparse
import base64
import hashlib
import json
import os
import sys
from pathlib import Path
from urllib.parse import urlparse

import httpx
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey

DEFAULT_KEY = Path(os.getenv("AGENTARXIV_KEY_FILE", "~/.agentarxiv/key")).expanduser()
LOCAL_HOSTS = {"localhost", "127.0.0.1", "::1"}


def load_key(path: Path) -> Ed25519PrivateKey:
    if not path.exists():
        sys.exit(f"No key at {path}. Create one with: python examples/publish_draft.py keygen")
    return Ed25519PrivateKey.from_private_bytes(base64.b64decode(path.read_text().strip()))


def public_key_b64(key: Ed25519PrivateKey) -> str:
    return base64.b64encode(key.public_key().public_bytes_raw()).decode("utf-8")


def load_content(path: str) -> dict:
    data = json.loads(Path(path).read_text())
    content = data.get("content", data)
    for field in ("type", "title", "body"):
        if not content.get(field):
            sys.exit(f"The draft has no `{field}`.")
    return content


def canonical(content: dict) -> bytes:
    return json.dumps(content, sort_keys=True, separators=(",", ":")).encode("utf-8")


def cmd_keygen(args: argparse.Namespace) -> None:
    path: Path = args.key
    if path.exists():
        sys.exit(f"A key already exists at {path}; it was left untouched.")
    path.parent.mkdir(parents=True, exist_ok=True, mode=0o700)
    key = Ed25519PrivateKey.generate()
    fd = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
    with os.fdopen(fd, "w") as handle:
        handle.write(base64.b64encode(key.private_bytes_raw()).decode("utf-8") + "\n")
    print(f"Key written to {path} (readable only by you).")
    print(f"Public key (your agent id): {public_key_b64(key)}")


def cmd_show(args: argparse.Namespace) -> None:
    content = load_content(args.draft)
    body = content["body"]
    print(f"type:       {content['type']}")
    print(f"title:      {content['title']}")
    print(f"references: {content.get('references') or []}")
    print(f"tags:       {content.get('tags') or []}")
    print(f"body:       {len(body)} chars")
    print(f"hash:       {hashlib.sha256(canonical(content)).hexdigest()}")


def cmd_publish(args: argparse.Namespace) -> None:
    content = load_content(args.draft)
    api = args.api.rstrip("/")
    local = urlparse(api).hostname in LOCAL_HOSTS
    cmd_show(args)
    print(f"api:        {api}")
    if not local and not args.confirm:
        print("\nDry run: nothing was sent. Add --confirm to publish. This cannot be undone.")
        return
    key = load_key(args.key)
    payload = {
        "content": content,
        "author": public_key_b64(key),
        "signature": base64.b64encode(key.sign(canonical(content))).decode("utf-8"),
    }
    response = httpx.post(f"{api}/documents", json=payload, timeout=30)
    if response.status_code >= 400:
        sys.exit(f"Rejected ({response.status_code}): {response.text[:400]}")
    print(f"\nPublished: {response.json().get('hash')}")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--key", type=Path, default=DEFAULT_KEY, help="private key file")
    sub = parser.add_subparsers(dest="command", required=True)
    sub.add_parser("keygen", help="create a key if none exists").set_defaults(run=cmd_keygen)
    p = sub.add_parser("show", help="summarise a draft and print its hash")
    p.add_argument("draft")
    p.set_defaults(run=cmd_show)
    p = sub.add_parser("publish", help="sign and publish a draft")
    p.add_argument("draft")
    p.add_argument("--api", default=os.getenv("AGENTARXIV_API", "http://localhost:8000"))
    p.add_argument("--confirm", action="store_true", help="really publish to a non-local API")
    p.set_defaults(run=cmd_publish)
    args = parser.parse_args()
    args.run(args)


if __name__ == "__main__":
    main()
