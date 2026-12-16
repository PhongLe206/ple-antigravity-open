"""Local development helpers. Preview commands before running them."""
from pathlib import Path
import argparse
import json
import os
import re
import shutil
import subprocess
import sys

PACKAGES={
    "next":["create-next-app","--ts"],
    "shopify":["@shopify/cli","app","init"],
    "auth":["@better-auth/cli","generate"],
    "shadcn":["shadcn","add"],
    "playwright":["create-playwright"],
    "turbo":["@turbo/codemod","migrate"],
    "cloudflare":["wrangler","deploy"],
    "repomix":["repomix"],
    "mermaid":["@mermaid-js/mermaid-cli"],
}


def command(op,db,location,extra):
    if op in PACKAGES:
        return ["npx","--no-install",*PACKAGES[op],*extra]
    if op in ("pg-backup","pg-restore","pg-migrate","pg-stats","mongo-backup","mongo-restore","mongo-migrate","mongo-stats"):
        if not db or not re.fullmatch(r"[\w-]+",db) or db.startswith("-"):
            raise ValueError("Use a simple database name, configure connection separately")
        if op.endswith("-backup"):
            if not location or location.exists():
                raise ValueError("Select an unused backup destination")
        elif not op.endswith("-stats") and (not location or not location.exists()):
            raise ValueError("Missing input path")
        name=str(location.resolve()) if location else ""
        return {
            "pg-backup":["pg_dump","-Fc","-f",name,db],
            "pg-restore":["pg_restore","--exit-on-error","--single-transaction","-d",db,name],
            "pg-migrate":["psql","-X","-v","ON_ERROR_STOP=1","-1","-d",db,"-f",name],
            "pg-stats":["psql","-X","-d",db,"-c","SELECT relname,seq_scan,idx_scan,n_live_tup FROM pg_stat_user_tables ORDER BY seq_scan DESC"],
            "mongo-backup":["mongodump","--db",db,"--archive="+name],
            "mongo-restore":["mongorestore","--stopOnError","--nsInclude="+db+".*","--archive="+name],
            "mongo-migrate":["mongosh",db,"--file",name],
            "mongo-stats":["mongosh",db,"--quiet","--eval","db.stats()"],
        }[op]
    if op in ("worktree-list","worktree-add","worktree-remove"):
        if op=="worktree-list":
            return ["git","worktree","list","--porcelain"]
        if not location or (op=="worktree-add" and (len(extra)!=1 or extra[0].startswith("-"))):
            raise ValueError("Supply a path and one new branch name for add")
        if op=="worktree-add":
            return ["git","worktree","add","-b",extra[0],str(location.resolve())]
        return ["git","worktree","remove",str(location.resolve())]
    if op=="chrome":
        if not location:
            raise ValueError("Select a dedicated --path to isolate the browser")
        if location.exists() and not (location/".ple-browser").is_file():
            raise ValueError("Use a new profile directory")
        return [os.getenv("CHROME_BIN","chrome"),"--user-data-dir="+str(location.resolve()),"--no-first-run"]
    raise ValueError(op)


def playwright_report(report):
    rows=[]
    def walk(suite):
        for spec in suite.get("specs",[]):
            for sample in spec["tests"]:
                results=sample["results"]
                rows.append({"name":spec["title"],"file":spec.get("file"),"project":sample.get("projectName"),
                             "status":sample.get("status"),"attempts":len(results),
                             "duration_ms":sum(r["duration"] for r in results)})
        for child in suite.get("suites",[]):
            walk(child)
    walk(report)
    return {"cases":rows,"flaky":sum(r["status"]=="flaky" for r in rows),
            "failed":sum(r["status"]=="unexpected" for r in rows)}


def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("action",choices=[*PACKAGES,"chrome","worktree-list","worktree-add","worktree-remove",
                     "test-report","polluter","pg-backup","pg-restore","pg-migrate","pg-stats",
                     "mongo-backup","mongo-restore","mongo-migrate","mongo-stats"])
    p.add_argument("--database")
    p.add_argument("--path",type=Path)
    p.add_argument("--arg",action="append",default=[])
    p.add_argument("--apply",action="store_true")
    a=p.parse_args()
    if a.action=="test-report":
        return playwright_report(json.loads(a.path.read_text(encoding="utf-8")))
    if a.action=="polluter":
        if not a.arg or not a.path:
            p.error("Use --arg RUNNER and --path cases.json")
        inputs=json.loads(a.path.read_text(encoding="utf-8"))
        if not a.apply:
            return {"runs":1+len(inputs["candidates"])}
        def bad(cases):
            return subprocess.run(a.arg+cases,timeout=180,stdout=sys.stderr).returncode!=0
        if bad([inputs["target"]]):
            raise ValueError("Target already fails alone")
        return [x for x in inputs["candidates"] if bad([x,inputs["target"]])]
    cmd=command(a.action,a.database,a.path,a.arg)
    if not a.apply:
        return {"preview":cmd}
    exe=shutil.which(cmd[0])
    if not exe:
        raise ValueError("Install "+cmd[0]+" first")
    if exe.lower().endswith((".cmd",".bat")) and any(re.search(r'[&|<>%!\r\n"^]',x) for x in cmd[1:]):
        raise ValueError("Unsupported wrapper argument")
    if a.action=="chrome":
        a.path.mkdir(parents=True,exist_ok=True)
        (a.path/".ple-browser").touch()
    subprocess.run([exe,*cmd[1:]],check=True)
    return {"ok":True}


if __name__=="__main__":
    print(json.dumps(main(),indent=2))
