"""Create the ignored Lab 13 environment file and a long, private owner password."""
from __future__ import annotations

import argparse
import secrets
import sys
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]


def set_value(lines: list[str], key: str, value: str) -> list[str]:
    prefix = f"{key}="
    result = [line for line in lines if not line.startswith(prefix)]
    result.append(f"{prefix}{value}")
    return result


def main() -> None:
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--email", default="owner@smarteye.kz", help="Public tunnel owner login")
    args = parser.parse_args()
    source = ROOT / ".env.lab12"
    target = ROOT / ".env.lab13"

    if target.exists():
        content = target.read_text(encoding="utf-8")
    elif source.exists():
        content = source.read_text(encoding="utf-8")
    else:
        raise SystemExit("Алдымен Lab 12 ортасын дайындап, .env.lab12 файлын жасаңыз.")

    lines = content.splitlines()
    current = next((line.partition("=")[2] for line in reversed(lines)
                    if line.startswith("ADMIN_PASSWORD=")), "")
    password = current if len(current) >= 24 else secrets.token_urlsafe(36)
    lines = set_value(lines, "ADMIN_EMAIL", args.email.strip().lower())
    lines = set_value(lines, "ADMIN_PASSWORD", password)
    target.write_text("\n".join(lines) + "\n", encoding="utf-8", newline="\n")
    print(f"Lab 13 дайын: әкімші {args.email.strip().lower()}; құпиясөз {target.name} ішінде сақталды.")


if __name__ == "__main__":
    main()
