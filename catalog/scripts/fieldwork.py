"""Local, non-networked utilities for project data. No service credentials required."""
import argparse
import html
import json
import sqlite3
import re
from pathlib import Path
from contextlib import closing
from collections import Counter
from defusedxml.ElementTree import fromstring


def fresh(output):
    if not output or output.exists() or output.is_symlink():
        raise ValueError("Specify an unused --output path")
    return output


def db_action(op, path, output, sql):
    # Migrations run on a disposable snapshot. The original connection is read-only.
    with closing(sqlite3.connect(path.resolve().as_uri()+"?mode=ro", uri=True)) as src:
        if op == "db-plan":
            return list(src.execute("EXPLAIN QUERY PLAN "+sql))
        if op == "db-check":
            return {"integrity":list(src.execute("PRAGMA quick_check")),
                    "foreign_keys":list(src.execute("PRAGMA foreign_key_check")),
                    "indexes":list(src.execute("SELECT tbl_name,name FROM sqlite_master WHERE type='index'"))}
        fresh(output).touch(exist_ok=False)
        with closing(sqlite3.connect(output)) as dest:
            src.backup(dest)
            if op == "db-migrate":
                dest.execute("PRAGMA foreign_keys = ON")
                dest.execute("BEGIN")
                dest.set_authorizer(lambda action,*_: sqlite3.SQLITE_DENY if action in
                    (sqlite3.SQLITE_ATTACH,sqlite3.SQLITE_DETACH,sqlite3.SQLITE_PRAGMA,
                     sqlite3.SQLITE_TRANSACTION) else sqlite3.SQLITE_OK)
                dest.execute(sql)
                dest.set_authorizer(None)
                dest.commit()
            return list(dest.execute("PRAGMA integrity_check"))


def search(path, query):
    terms = set(re.findall(r"\w+", query.casefold()))
    results = []
    for name in sorted(path.rglob("*")):
        if (name.suffix.lower() not in {".md",".txt",".json",".csv",".mdx"} or
                not name.is_file() or name.is_symlink() or name.stat().st_size > 2000000 or
                not name.resolve().is_relative_to(path.resolve()) or
                any(p.startswith(".") for p in name.relative_to(path).parts)):
            continue
        text = name.read_text(encoding="utf-8",errors="replace")
        words = Counter(re.findall(r"\w+",text.casefold()))
        score = sum(min(words[w],6) for w in terms)
        if score:
            results.append((score,str(name.relative_to(path))))
    return sorted(results, key=lambda x:(-x[0],x[1]))[:20]


def design(data):
    bg,fg,accent = [data[k] for k in ["background","text","accent"]]
    def luma(color):
        if not re.fullmatch("#[a-fA-F0-9]{6}",color):
            raise ValueError("Expected #RRGGBB")
        rgb = [int(color[i:i+2],16)/255 for i in [1,3,5]]
        return sum(w*(x/12.92 if x <= 0.04045 else ((x+0.055)/1.055)**2.4)
                   for w,x in zip([.2126,.7152,.0722],rgb))
    def contrast(a,b):
        lo,hi=sorted([luma(a),luma(b)])
        return (hi+.05)/(lo+.05)
    ratio = contrast(bg,fg)
    on_accent = max(["#FFFFFF","#000000"],key=lambda c:contrast(c,accent))
    return f"""<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width">
<title>{html.escape(data['name'])}</title>
<style>:root{{--bg:{bg};--text:{fg};--accent:{accent};--on-accent:{on_accent}}}
body{{margin:10vw auto;padding:0 6vw;max-width:48rem;background:var(--bg);color:var(--text);font:1.15rem/1.6 system-ui}}
h1{{font-size:clamp(2.5rem,7vw,5rem);line-height:1.05}}strong{{display:inline-block;padding:.7em 1.4em;border-radius:1em;background:var(--accent);color:var(--on-accent)}}</style>
<main><small>COLOR STUDY / {bg} + {fg}</small><h1>{html.escape(data['name'])}</h1>
<p>Text contrast {ratio:.2f} to 1 · {'Review text contrast' if ratio < 4.5 else 'Meets 4.5 to 1'}</p>
<strong>Accent {accent}</strong></main>"""


def run(opts):
    op,path = opts.action,opts.input
    if op.startswith("db-"):
        return db_action(op,path,opts.output,opts.query)
    if op == "search":
        return search(path,opts.query)
    text = path.read_text(encoding="utf-8")
    if op == "design":
        result = design(json.loads(text))
        with fresh(opts.output).open("x",encoding="utf-8") as f:
            f.write(result)
        return {"output":str(opts.output)}
    if op == "svg-check":
        root = fromstring(text)
        if root.tag.split("}")[-1] != "svg":
            raise ValueError("Expected an SVG document")
        return {"viewBox":root.get("viewBox"),"elements":len(list(root.iter())),
                "titles":[e.text for e in root.iter() if e.tag.split("}")[-1]=="title"]}
    if op == "docs":
        return [{"title":title,"url":url} for title,url in re.findall(r"\[([^\]]+)\]\((https://[^)]+)\)",text)
                if opts.query.casefold() in (title+" "+url).casefold()]
    if op == "compression":
        other = opts.compare.read_text(encoding="utf-8")
        terms = [w.strip() for w in opts.query.split(",") if w.strip()]
        return {"byte_savings":len(text.encode())-len(other.encode()),
                "missing":[w for w in terms if w in text and w not in other]}
    if op == "container":
        lines = text.splitlines()
        return {"stages":[s for s in lines if s.upper().startswith("FROM ")],
                "unbounded_copy":[i for i,s in enumerate(lines,1) if re.match(r"(?i)COPY\s+\.\s+",s)],
                "user_directives":[s for s in lines if s.upper().startswith("USER ")]}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("action",choices="db-plan db-check db-backup db-migrate search design svg-check docs compression container".split())
    parser.add_argument("input",type=Path)
    parser.add_argument("--compare",type=Path)
    parser.add_argument("--query",default="")
    parser.add_argument("--output",type=Path)
    print(json.dumps(run(parser.parse_args()),indent=2))
