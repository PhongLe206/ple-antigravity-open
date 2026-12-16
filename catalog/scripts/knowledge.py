"""Index a trusted local set of notes and sources in a searchable SQLite graph."""
import argparse
import json
from pathlib import Path
import re
import sqlite3
from contextlib import closing


def create(db,files):
    db.executescript("""
        CREATE VIRTUAL TABLE pages USING fts5(path,body);
        CREATE TABLE edges(source TEXT,target TEXT,relation TEXT,UNIQUE(source,target,relation));
    """)
    for file in files:
        if file.is_symlink() or not file.is_file() or file.stat().st_size>4*1024**2:
            raise ValueError("Select regular text files up to 4 MiB")
        name=str(file)
        text=file.read_text(encoding="utf-8-sig")
        db.execute("INSERT INTO pages(path,body) VALUES (?,?)",(name,text))
        for relation,pattern in [
            ("link",r"\]\(([^)]+)\)"),
            ("import",r"""(?m)(?:\bfrom\s+|\bimport\s+|\brequire\(\s*)["']?([.\w/@-]+)"""),
            ("topic",r"(?m)^#+\s+(.+)$"),
            ("symbol",r"(?m)^\s*(?:export\s+)?(?:async\s+)?(?:def|class|function)\s+(\w+)")]:
            db.executemany("INSERT OR IGNORE INTO edges VALUES (?,?,?)",
                           [(name,tag,relation) for tag in re.findall(pattern,text)])
    db.commit()


def query(db,term):
    clean='"'+term.replace('"','""')+'"'
    hits=list(db.execute("SELECT path,snippet(pages,1,'[',']','...',20) FROM pages WHERE pages MATCH ? ORDER BY rank LIMIT 30",(clean,)))
    edges=list(db.execute("SELECT source,relation,target FROM edges WHERE instr(lower(target),lower(?)) OR source=? LIMIT 100",(term,term)))
    return {"matches":hits,"edges":edges}


if __name__=="__main__":
    cli=argparse.ArgumentParser(description=__doc__)
    cli.add_argument("index",type=Path)
    group=cli.add_mutually_exclusive_group(required=True)
    group.add_argument("--files",nargs="+",type=Path)
    group.add_argument("--query")
    a=cli.parse_args()
    if a.files:
        a.index.touch(exist_ok=False)
        with closing(sqlite3.connect(a.index)) as db:
            create(db,a.files)
    else:
        with closing(sqlite3.connect(a.index.resolve().as_uri()+"?mode=ro",uri=True)) as db:
            print(json.dumps(query(db,a.query),indent=2))
