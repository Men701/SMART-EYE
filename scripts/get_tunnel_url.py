"""Print the active Quick Tunnel URL without dumping container logs or secrets."""
from __future__ import annotations

import re
import subprocess
import sys
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
COMPOSE = [
    "docker", "compose", "--env-file", ".env.lab13",
    "-f", "docker-compose.yml", "-f", "docker-compose.lab12.yml",
    "-f", "docker-compose.lab13.yml", "logs", "--no-color", "--tail=100", "cloudflared",
]


def main() -> None:
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    result = subprocess.run(COMPOSE, cwd=ROOT, text=True, capture_output=True, check=False)
    match = re.search(r"https://[a-z0-9-]+\.trycloudflare\.com", result.stdout + result.stderr)
    if result.returncode or not match:
        raise SystemExit("Quick Tunnel URL табылмады. docker compose logs cloudflared пәрменін тексеріңіз.")
    print(match.group(0))
    print("Бұл уақытша URL cloudflared жұмыс істеп тұрған кезде ғана қолжетімді.")


if __name__ == "__main__":
    main()
