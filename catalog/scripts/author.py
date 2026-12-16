"""Scaffold, validate, package and benchmark skills using local examples or a trusted runner."""
import argparse
import html
import json
from pathlib import Path
import re
import subprocess
from zipfile import ZipFile,ZIP_DEFLATED


def validate(folder):
    source=(folder/"SKILL.md").read_text(encoding="utf-8")
    parts=source.split("\n---\n",1)
    if not source.startswith("---\n") or len(parts)!=2 or not parts[1].strip():
        raise ValueError("Expected front matter and a procedure")
    if not re.fullmatch("agk-[a-z0-9-]+",folder.name) or not re.search(r"(?m)^name: "+re.escape(folder.name)+"$",parts[0]):
        raise ValueError("Skill name must match its directory")
    if len(parts[1].encode())>23500 or not re.search(r"(?m)^description: .{10,300}$",parts[0]):
        raise ValueError("Invalid body length or description")
    return source


def package(folder,output):
    validate(folder)
    if not output or output.suffix.lower()!=".zip":
        raise ValueError("Use --output NAME.zip")
    with ZipFile(output,"x",ZIP_DEFLATED) as z:
        for path in sorted(folder.rglob("*")):
            rel=path.relative_to(folder)
            if any(s.startswith(".") or s in {"__pycache__","node_modules"} for s in rel.parts):
                continue
            if path.is_symlink() or not path.resolve().is_relative_to(folder.resolve()):
                raise ValueError("Linked path")
            if path.is_file() and path.suffix in {".md",".json",".py",".js",".mjs",".txt",".csv"}:
                z.write(path,folder.name+"/"+rel.as_posix())


def evaluate(examples,invoke):
    outcomes=[]
    for ex in examples:
        result=invoke(ex["query"])
        if type(result)!=bool or type(ex["should_trigger"])!=bool:
            raise ValueError("Expect boolean labels")
        outcomes.append([ex["query"],ex["should_trigger"],result])
    correct=sum(e==p for _,e,p in outcomes)
    tp=sum(e and p for _,e,p in outcomes)
    return dict(rows=outcomes,accuracy=correct/max(1,len(outcomes)),
                precision=tp/max(1,sum(p for _,_,p in outcomes)),recall=tp/max(1,sum(e for _,e,_ in outcomes)))


def main():
    cli=argparse.ArgumentParser(description=__doc__)
    cli.add_argument("action",choices=["new","pack","validate","benchmark","agentize"])
    cli.add_argument("folder",type=Path)
    cli.add_argument("--description")
    cli.add_argument("--output",type=Path)
    cli.add_argument("--examples",type=Path)
    cli.add_argument("--runner",nargs="+")
    cli.add_argument("--apply",action="store_true")
    cli.add_argument("--function",help="Python module:function taking JSON data")
    a=cli.parse_args()
    if a.action=="agentize":
        if not a.function or not re.fullmatch(r"[a-zA-Z_]\w*(\.[a-zA-Z_]\w*)*:[a-zA-Z_]\w*",a.function):
            cli.error("Provide --function module:function")
        module,fn=a.function.split(":")
        with (a.folder/"agent_cli.py").open("x",encoding="utf-8") as f:
            f.write(f"import json,sys\nfrom {module} import {fn} as invoke\nif __name__=='__main__':\n    print(json.dumps(invoke(json.load(sys.stdin))))\n")
        return {"created":"agent_cli.py"}
    if a.action=="new":
        if not re.fullmatch("agk-[a-z0-9-]+",a.folder.name) or not a.description or not 10<=len(a.description)<=270:
            cli.error("Use agk- prefix and descriptive --description")
        a.folder.mkdir()
        (a.folder/"SKILL.md").write_text("---\nname: "+a.folder.name+"\ndescription: "+json.dumps(a.description,ensure_ascii=False)+
            "\n---\n# Procedure\n\n"+a.description+"\n\n## Check\n\nVerify the outcome with a representative case.\n",encoding="utf-8")
    source=validate(a.folder)
    if a.action=="pack":
        package(a.folder,a.output)
    elif a.action=="benchmark":
        if not a.apply or not a.runner:
            cli.error("Choose a trusted --runner and --apply")
        def call(query):
            payload=json.dumps(dict(query=query,skill=source))
            proc=subprocess.run(a.runner,input=payload,capture_output=True,text=True,encoding="utf-8",check=True,timeout=90)
            return json.loads(proc.stdout)["trigger"]
        result=evaluate(json.loads(a.examples.read_text(encoding="utf-8")),call)
        if a.output:
            with a.output.open("x",encoding="utf-8") as f:
                f.write('<meta charset="utf-8"><h1>Benchmark</h1><pre>'+html.escape(json.dumps(result,ensure_ascii=False,indent=2))+"</pre>")
        return result
    return {"valid":True}


if __name__=="__main__":
    print(json.dumps(main(),indent=2))
