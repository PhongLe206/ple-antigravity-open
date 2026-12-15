"""Compare recorded tools/list and tools/call replies with an expected list."""
import argparse
import json
from pathlib import Path


def check(reply, required):
    names = [tool["name"] for tool in reply.get("result", {}).get("tools", [])]
    missing = sorted(set(required) - set(names))
    failed = "error" in reply or reply.get("result", {}).get("isError", False)
    return {"missing": missing, "tools": names, "ok": not (missing or failed) and "result" in reply}


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("reply", type=Path)
    cli.add_argument("--expect", nargs="*", default=[])
    args = cli.parse_args()
    report = check(json.loads(args.reply.read_text(encoding="utf-8")), args.expect)
    print(json.dumps(report))
    raise SystemExit(0 if report["ok"] else 1)
