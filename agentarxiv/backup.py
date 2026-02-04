from __future__ import annotations

import json

from .services.backup import run_backup_from_env


def main() -> None:
    result = run_backup_from_env()
    print(json.dumps(result, indent=2))


if __name__ == "__main__":
    main()
