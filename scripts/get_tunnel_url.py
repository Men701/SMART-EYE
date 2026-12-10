"""Print the active Quick Tunnel URL without dumping container logs or secrets."""
from __future__ import annotations

import re
import subprocess
import sys


CONTAINER_NAME = "smarteye-cloudflared"


def main() -> None:
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    result = subprocess.run(
        ["docker", "logs", "--tail=100", CONTAINER_NAME],
        text=True,
        capture_output=True,
        check=False,
    )
    logs = result.stdout + result.stderr
    if result.returncode:
        raise SystemExit(
            f"{CONTAINER_NAME} журналын оқу мүмкін болмады. Docker Desktop пен docker ps күйін тексеріңіз."
        )
    matches = list(re.finditer(r"https://[a-z0-9-]+\.trycloudflare\.com", logs))
    if not matches:
        raise SystemExit("Quick Tunnel URL табылмады. Docker контейнер журналын тексеріңіз.")
    latest = matches[-1]
    print(f"Quick Tunnel URL: {latest.group(0)}")
    if re.search(r"Registered tunnel connection", logs[latest.end():], re.IGNORECASE):
        print("Осы URL-ден кейін tunnel connection тіркелген.")
    else:
        print("Ескерту: соңғы URL-ден кейін тіркелген tunnel connection көрінбейді.")
    print("Бұл уақытша URL cloudflared жұмыс істеп тұрған кезде ғана қолжетімді.")


if __name__ == "__main__":
    main()
