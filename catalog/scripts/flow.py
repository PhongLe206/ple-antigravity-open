"""Project workflows with evidence, review checkpoints and resumable state."""
import argparse
from contextlib import contextmanager
import json
import os
from pathlib import Path
import re
import subprocess
import tempfile
from datetime import datetime, timezone

ROLES = {
    "plan": ("planner", "Define scope, acceptance cases, dependencies and rollback"),
    "inspect": ("researcher", "Map the request to existing files, conventions and prior work"),
    "diagnose": ("debugger", "Produce a reproducer and isolate the first divergence"),
    "implement": ("fullstack-developer", "Implement a focused change with a regression case"),
    "verify": ("tester", "Run tests on the current working tree and record results"),
    "review": ("code-reviewer", "Check the diff, migration, permissions and failure paths"),
    "journal": ("journal-writer", "Record decisions, changed behavior and remaining risks"),
    "release": ("git-manager", "Confirm destination, approvals, exact revision and remote checks"),
    "handoff": ("project-manager", "Reconcile scope, blockers, owners and next actions"),
}
ROUTES = {
    "plan":"inspect plan review handoff",
    "cook":"inspect plan implement verify review handoff",
    "fix":"diagnose implement verify review handoff",
    "vibe":"inspect plan implement verify review journal release handoff",
    "ship":"verify review journal release handoff",
}
PANEL = {
    "product":"Which user outcome improves and which assumption would invalidate it?",
    "architecture":"What contract might break and what smaller change could preserve it?",
    "security":"Which identities or data gain access and how is least privilege enforced?",
    "quality":"Which failure is hardest to observe and which fixture would expose it?",
    "operations":"What is the rollout signal, stop threshold and recovery procedure?",
}


def utc():
    return datetime.now(timezone.utc).isoformat()


def git(root,*args):
    return subprocess.check_output(["git","-C",str(root),*args],encoding="utf-8",errors="replace").strip()


def build(route,goal):
    if route=="auto":
        route = "fix" if re.search(r"\b(bug|fix|error|lỗi|regression)\b",goal,re.I) else "cook"
    return dict(route=route,goal=goal,created=utc(),history=[],steps=[
        dict(task=x,owner="agk-"+ROLES[x][0],deliverable=ROLES[x][1],status="pending")
        for x in ROUTES[route].split()])


def advance(state,action,note,approve=False,owner=None):
    current=next((s for s in state["steps"] if s["status"]!="done"),None)
    if not current:
        raise ValueError("All steps complete")
    if action=="assign":
        if not owner or not re.fullmatch(r"[\w.-]+",owner):
            raise ValueError("Supply an owner")
        current["owner"]=owner
    elif action=="block":
        current["status"]="blocked"
    elif action=="resume":
        if current["status"]!="blocked":
            raise ValueError("Current step is not blocked")
        current["status"]="pending"
    elif action=="done":
        if current["status"]=="blocked":
            raise ValueError("Resolve the blocker first")
        if current["task"] in {"plan","review","release"} and not approve:
            raise ValueError("Explicit --approve required")
        current.update(status="done",evidence=note)
    else:
        raise ValueError(action)
    state["history"].append(dict(at=utc(),action=action,step=current["task"],note=note,owner=current["owner"]))


@contextmanager
def transaction(file):
    if any(p.is_symlink() or (hasattr(p,"is_junction") and p.is_junction()) for p in file.absolute().parents):
        raise ValueError("Refusing linked state directory")
    file.parent.mkdir(parents=True,exist_ok=True)
    if file.is_symlink():
        raise ValueError("Refusing linked state")
    lock=file.with_name(file.name+".lock")
    with lock.open("x") as guard:
        guard.write(str(os.getpid()))
    try:
        yield
    finally:
        lock.unlink()


def save(file,state):
    with tempfile.NamedTemporaryFile(mode="w",encoding="utf-8",dir=file.parent,delete=False) as t:
        json.dump(state,t,ensure_ascii=False,indent=2)
    os.replace(t.name,file)


def panel(proposal,answers):
    result=[]
    for role,q in PANEL.items():
        reply=answers.get(role,{})
        verdict=reply.get("vote","pending")
        if verdict not in {"pending","accept","revise","reject"} or (verdict!="pending" and not reply.get("reason")):
            raise ValueError("Supply a valid vote and reason")
        result.append(dict(role=role,question=q,vote=verdict,reason=reply.get("reason")))
    votes={r["vote"] for r in result}
    return dict(proposal=proposal,reviews=result,decision=next(x for x in ["reject","revise","pending","accept"] if x in votes))


def compare(source,target,feature):
    result={}
    for label,root in [("source",source),("target",target)]:
        hits=subprocess.run(["git","-C",str(root),"grep","-IilF","-e",feature,"--","*.py","*.js","*.mjs","*.go","*.tsx","*.ts","*.java","*.rs","*.cs"],
                            capture_output=True,text=True,encoding="utf-8")
        if hits.returncode not in (0,1):
            raise ValueError("Cannot inspect checkout")
        result[label]=dict(revision=git(root,"rev-parse","HEAD"),files=hits.stdout.splitlines())
    a,b=[set(r["files"]) for r in result.values()]
    return dict(feature=feature,checkouts=result,unique_paths=sorted(a-b),shared_paths=sorted(a&b))


def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("action",choices=["start","done","assign","block","resume","status","board","predict","compare","handoff","retro"])
    p.add_argument("--state",type=Path,default=Path(".agk/state/workflow.json"))
    p.add_argument("--route",choices=["auto",*ROUTES],default="auto")
    p.add_argument("--goal")
    p.add_argument("--owner")
    p.add_argument("--evidence")
    p.add_argument("--approve",action="store_true")
    p.add_argument("--responses",type=Path)
    p.add_argument("--source",type=Path)
    p.add_argument("--days",type=int,default=14)
    a=p.parse_args()
    if a.action in {"start","compare","predict"} and not a.goal:
        p.error("--goal required")
    if a.action=="compare":
        if not a.source:
            p.error("Supply --source PATH to a trusted Git checkout")
        return compare(a.source,Path.cwd(),a.goal)
    if a.action=="predict":
        return panel(a.goal,json.loads(a.responses.read_text(encoding="utf-8")) if a.responses else {})
    if a.action in {"handoff","retro"}:
        history=git(".","log","--format=%h %as %s",f"--since={a.days} days ago")
        return dict(branches=git(".","branch","-avv","--no-color").splitlines(),changes=git(".","status","--short").splitlines(),
                    worktrees=git(".","worktree","list").splitlines(),commits=history.splitlines(),
                    commit_count=len(history.splitlines()),plans=[str(f) for f in Path("plans").glob("*/plan.md")])
    if a.action in {"board","status"}:
        state=json.loads(a.state.read_text(encoding="utf-8"))
        if a.action=="board":
            return {k:[s for s in state["steps"] if s["status"]==k] for k in ("pending","blocked","done")}
        return state
    with transaction(a.state):
        if a.action=="start":
            if a.state.exists():
                p.error("Use a new state path")
            state=build(a.route,a.goal)
        else:
            if not a.evidence or not a.evidence.strip():
                p.error("Supply --evidence")
            state=json.loads(a.state.read_text(encoding="utf-8"))
            advance(state,a.action,a.evidence,a.approve,a.owner)
        save(a.state,state)
        return state


if __name__=="__main__":
    print(json.dumps(main(),indent=2))
