"""Local utilities for Ple Antigravity Open. Output is always a new file."""
import argparse
from collections import Counter
from html import escape
import json
import re
from pathlib import Path
import subprocess
from urllib.parse import quote


def reader(text):
    nav, body = [], []
    code = False
    for line in text.splitlines():
        if line.startswith("~~~") or line.startswith(chr(96)*3):
            body.append("</code></pre>" if code else "<pre><code>")
            code = not code
            continue
        if code:
            body.append(escape(line)+"\n")
            continue
        heading = re.match(r"^(#{1,6})\s+(.+)", line)
        if heading:
            level, text = len(heading[1]), escape(heading[2])
            key = f"chapter-{len(nav)+1}"
            nav.append(f'<li><a href="#{key}">{text}</a></li>')
            body.append(f'<h{level} id="{key}">{text}</h{level}>')
        elif line:
            body.append("<p>"+escape(line)+"</p>")
    if code:
        body.append("</code></pre>")
    return ('<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width">'
            '<title>Reading view</title><style>body{color-scheme:light dark;margin:5vw auto;padding:0 5vw;'
            'max-width:68ch;font:1.2rem/1.7 Georgia,serif;overflow-wrap:anywhere}pre{overflow:auto}'
            'nav{font:1rem/1.5 system-ui;border-bottom:1px solid currentColor}</style><nav><ol>'
            + "".join(nav) + "</ol></nav><main>" + "".join(body) + "</main>")


def tracked(root):
    paths = subprocess.check_output(["git","ls-files","-z"],cwd=root).decode().split("\0")
    for name in sorted(paths):
        file = root/name
        if not name or any(x.startswith(".") or x in {"dist","node_modules","build","vendor"} for x in Path(name).parts):
            continue
        if not file.is_file() or file.is_symlink() or not file.resolve().is_relative_to(root.resolve()):
            continue
        if file.stat().st_size <= 1024**2:
            yield name, file


def graph(root):
    sources = {name: path for name,path in tracked(root)
               if path.suffix in {".js",".mjs",".cjs",".ts",".tsx",".jsx"}}
    nodes = {name:"n"+str(i) for i,name in enumerate(sources)}
    lines = ["flowchart LR"]
    for name,path in sources.items():
        label = re.sub(r"[^a-zA-Z0-9_. /-]", "_", name)
        lines.append(f'  {nodes[name]}["{label}"]')
        deps = re.findall(r"""(?:from\s*|import\s*\(?\s*|require\(\s*)['"](\.[^'"]+)""",
                          path.read_text(encoding="utf-8"))
        for spec in sorted(set(deps)):
            dest = (path.parent/spec).resolve()
            if not dest.is_relative_to(root.resolve()):
                continue
            base = dest.relative_to(root.resolve()).as_posix()
            for suffix in ["",".ts",".tsx",".js",".jsx",".mjs","/index.js","/index.ts"]:
                if base+suffix in nodes:
                    lines.append(f"  {nodes[name]} --> {nodes[base+suffix]}")
                    break
    return "\n".join(lines)


def transform(op, file):
    if op == "reader":
        return reader(file.read_text(encoding="utf-8-sig"))
    if op == "graph":
        return graph(file)
    if op == "index":
        rows = ["# Documentation\n"]
        for name,path in tracked(file):
            if path.suffix not in {".md",".mdx"}:
                continue
            title = re.search(r"(?m)^# (.+)$", path.read_text(encoding="utf-8"))
            rows.append("- ["+(title[1] if title else path.stem)+"]("+quote(name)+")")
        return "\n".join(rows)
    text = file.read_text(encoding="utf-8")
    if op == "context":
        lines = [s.strip() for s in text.splitlines() if s.strip()]
        duplicate = sum((n-1)*len(line) for line,n in Counter(lines).items())
        return json.dumps(dict(chars=len(text), bytes=len(text.encode()), lines=len(lines),
                               repeated_chars=duplicate, estimated_tokens=(len(text)+3)//4))
    if op == "progress":
        tasks = re.findall(r"(?m)^\s*[-*]\s+\[([ xX])\]\s+(.+)", text)
        return json.dumps(dict(total=len(tasks),done=sum(k!=" " for k,_ in tasks),
                               pending=[s for k,s in tasks if k==" "]))
    if op == "style":
        sentences = [s for s in re.split(r"[.!?]+",text) if s.strip()]
        return json.dumps(dict(words=len(text.split()),sentences=len(sentences),
                          mean_sentence_words=len(text.split())/max(1,len(sentences)),
                          heading_count=len(re.findall(r"(?m)^#+ ",text))))
    raise ValueError("Unknown operation")


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("operation",choices="reader graph index context progress style resize".split())
    cli.add_argument("input",type=Path)
    cli.add_argument("output",type=Path)
    cli.add_argument("--width",type=int,default=1600)
    args = cli.parse_args()
    if args.operation == "resize":
        from PIL import Image,ImageOps
        with Image.open(args.input) as img:
            image = ImageOps.exif_transpose(img)
            if not 0 < args.width <= 16384:
                cli.error("Invalid width")
            image.thumbnail((args.width,image.height),Image.Resampling.LANCZOS)
            with args.output.open("xb") as stream:
                image.save(stream,format=Image.registered_extensions()[args.output.suffix.lower()])
    else:
        output = transform(args.operation,args.input)
        with args.output.open("x",encoding="utf-8") as stream:
            stream.write(output+"\n")
