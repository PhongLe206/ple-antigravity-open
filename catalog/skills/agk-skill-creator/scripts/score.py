"""A deterministic lexical baseline. No external calls or edits to the source skill."""
import argparse
import json
from pathlib import Path
import re
from collections import Counter


def words(text):
    return set(re.findall(r"\w{3,}", text.casefold())) - {"and","the","for","can","this","our","with","that","use"}


def measure(desc, examples):
    rows = []
    for ex in examples:
        common = sorted(words(desc) & words(ex["query"]))
        rows.append(dict(query=ex["query"], expected=ex["should_trigger"], predicted=len(common)>=2, matched=common))
    tp = sum(r["expected"] and r["predicted"] for r in rows)
    p = tp / max(1, sum(r["predicted"] for r in rows))
    r = tp / max(1, sum(r["expected"] for r in rows))
    return dict(provider_mode="local", description=desc, rows=rows,
                summary=dict(precision=p, recall=r, f1=2*p*r/(p+r) if p+r else 0))


def propose(desc, rows):
    counts = Counter()
    for row in rows:
        if row["expected"] and not row["predicted"]:
            counts.update(sorted(words(row["query"]) - words(desc)))
    avoid = set().union(*(words(row["query"]) for row in rows if not row["expected"]))
    extras = [w for w, _ in counts.most_common() if w not in avoid][:2]
    return (desc + (" (" + ", ".join(extras) + ")" if extras else ""))[:300]


def main(op):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--skill-path", type=Path, required=True)
    parser.add_argument("--mode", choices=["local"], default="local")
    if op == "improve":
        parser.add_argument("--eval-results", type=Path, required=True)
    else:
        parser.add_argument("--eval-set", type=Path, required=True)
    if op == "eval":
        parser.add_argument("--output", type=Path, required=True)
    if op == "loop":
        parser.add_argument("--results-dir", type=Path, required=True)
        parser.add_argument("--report", choices=["none","json"], default="json")
        parser.add_argument("--max-iterations", type=int, default=3)
    args = parser.parse_args()
    source = (args.skill_path/"SKILL.md").read_text(encoding="utf-8")
    desc = re.search(r"(?m)^description:\s*(.+)$", source)[1].strip('"')
    if op == "improve":
        rows = json.loads(args.eval_results.read_text(encoding="utf-8"))["rows"]
        print(json.dumps(dict(applied=False,description=propose(desc, rows))))
        return
    examples = json.loads(args.eval_set.read_text(encoding="utf-8"))
    if not examples or not all(isinstance(e.get("should_trigger"), bool) and e.get("query") for e in examples):
        parser.error("Provide non-empty query and boolean should_trigger pairs")
    if op == "eval":
        dest, result = args.output, measure(desc, examples)
    else:
        if not 1 <= args.max_iterations <= 100:
            parser.error("Use 1 to 100 iterations")
        history = []
        for _ in range(args.max_iterations):
            score = measure(desc, examples)
            history.append(score)
            next_desc = propose(desc, score["rows"])
            if next_desc == desc:
                break
            desc = next_desc
        args.results_dir.mkdir(parents=True,exist_ok=True)
        dest = args.results_dir/"results.json"
        result = dict(history=history,best=max(history,key=lambda x:x["summary"]["f1"]))
    with dest.open("x",encoding="utf-8") as out:
        json.dump(result,out,indent=2)
