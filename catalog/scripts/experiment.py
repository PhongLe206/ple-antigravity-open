"""Repeat a trusted evaluator over parameter candidates and rank comparable results."""
import argparse
from pathlib import Path
import subprocess
import json
import math
from statistics import median
import time


def optimize(candidates,evaluate,repeats=3,maximize=False):
    scores=[]
    if not candidates or not 1<=repeats<=50:
        raise ValueError("Provide at least one candidate and 1-50 repeats")
    for params in candidates:
        values=[]
        for i in range(repeats):
            value=evaluate(params,i)
            if type(value) not in (int,float) or not math.isfinite(value):
                raise ValueError("Evaluator must return a finite metric")
            values.append(value)
        scores.append(dict(params=params,median=median(values),samples=values))
    best=(max if maximize else min)(scores,key=lambda x:x["median"])
    return dict(best=best,baseline=scores[0],runs=scores)


def main():
    cli=argparse.ArgumentParser(description=__doc__)
    cli.add_argument("input",type=Path,help="JSON array of candidate objects, baseline first")
    cli.add_argument("output",type=Path)
    cli.add_argument("--repeats",type=int,default=3)
    cli.add_argument("--maximize",action="store_true")
    cli.add_argument("--seconds",type=int,default=120)
    cli.add_argument("--apply",action="store_true")
    cli.add_argument("--runner",nargs=argparse.REMAINDER,required=True)
    a=cli.parse_args()
    candidates=json.loads(a.input.read_text(encoding="utf-8"))
    if not isinstance(candidates,list) or not a.runner:
        cli.error("Supply candidate array and command")
    if not a.apply:
        return {"expected_invocations":len(candidates)*a.repeats,"seconds":a.seconds}
    if a.output.exists() or a.output.is_symlink():
        cli.error("Choose a new output")
    deadline=time.monotonic()+a.seconds
    def measure(params,i):
        left=deadline-time.monotonic()
        if left<=0:
            raise TimeoutError("Budget exhausted")
        result=subprocess.run(a.runner,input=json.dumps(dict(params=params,seed=i)),text=True,
                              encoding="utf-8",capture_output=True,check=True,timeout=left)
        return json.loads(result.stdout)["score"]
    result=optimize(candidates,measure,a.repeats,a.maximize)
    with a.output.open("x",encoding="utf-8") as f:
        json.dump(result,f,indent=2)
    return result["best"]


if __name__=="__main__":
    print(json.dumps(main()))
