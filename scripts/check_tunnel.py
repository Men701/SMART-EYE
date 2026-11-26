"""Check public Quick Tunnel HTTPS, health, static delivery and admin protection."""
from __future__ import annotations

import argparse
import json
import sys
from urllib.error import HTTPError
from urllib.request import Request, urlopen


def request(url: str):
    try:
        with urlopen(Request(url, method="GET"), timeout=20) as response:
            return response.status, response.headers, response.read()
    except HTTPError as response:
        return response.code, response.headers, response.read()


def main() -> None:
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("url", help="https://<random>.trycloudflare.com")
    base = parser.parse_args().url.rstrip("/")
    if not base.startswith("https://") or not base.endswith(".trycloudflare.com"):
        raise SystemExit("https://<name>.trycloudflare.com URL беріңіз.")

    status, _, body = request(f"{base}/health")
    health = json.loads(body)
    assert status == 200 and health.get("status") == "ok", "Application /health өтпеді"
    assert health.get("primary_recovery") is False, "Primary recovery false болуы керек"
    assert health.get("standby_recovery") is True, "Standby recovery true болуы керек"

    nginx_status, _, _ = request(f"{base}/nginx-health")
    assert nginx_status == 200, "Nginx health өтпеді"
    admin_status, _, _ = request(f"{base}/api/admin/project")
    assert admin_status in (401, 403), f"Owner-only API ашық тұр: HTTP {admin_status}"
    static_status, headers, _ = request(f"{base}/static/style.css")
    assert static_status == 200, f"Static CSS жоқ: HTTP {static_status}"
    assert headers.get("X-Static-Served-By", "").lower() == "nginx", "Static файл Nginx origin-нен берілмеді"

    print("HTTPS және /health: OK")
    print("/health:", json.dumps(health, ensure_ascii=False))
    print("Nginx health: OK; owner-only API: HTTP", admin_status)
    print("Nginx origin static CSS: OK")


if __name__ == "__main__":
    main()
