"""Produce a defensive incident brief from reviewed findings. No collection or network access."""
from collections import Counter
from pathlib import Path
import argparse
import json
from docx import Document
from docx.shared import RGBColor


def report(data,dest):
    items=data["findings"]
    count=Counter(i["severity"] for i in items)
    levels=["critical","high","medium","low","info"]
    if set(count)-set(levels):
        raise ValueError("Invalid severity")
    doc=Document()
    doc.add_heading(data["title"],0)
    doc.add_paragraph(data["summary"])
    doc.add_heading("Impact",1)
    for level,color in zip(levels,["8C1732","B84915","855E00","005D71","334455"]):
        row=doc.add_paragraph()
        row.add_run(f"{level.upper()}  {count[level]}   ").bold=True
        row.add_run("█"*round(24*count[level]/max(1,len(items)))).font.color.rgb=RGBColor.from_string(color)
    doc.add_heading("Timeline",1)
    for event in sorted(data.get("events",[]),key=lambda e:e["utc"]):
        doc.add_paragraph(event["utc"]+"  "+event["observation"])
    doc.add_heading("Findings and actions",1)
    table=doc.add_table(rows=0,cols=5)
    table.style="Table Grid"
    keys=["severity","observation","evidence","action","owner"]
    for row in [dict(zip(keys,map(str.title,keys))),*sorted(items,key=lambda e:levels.index(e["severity"]))]:
        for c,k in zip(table.add_row().cells,keys):
            c.text=str(row[k])
    doc.add_heading("Open questions",1)
    for question in data.get("questions",[]):
        doc.add_paragraph(question,style="List Bullet")
    with dest.open("xb") as stream:
        doc.save(stream)
    return dict(count)


if __name__=="__main__":
    cli=argparse.ArgumentParser(description=__doc__)
    cli.add_argument("input",type=Path)
    cli.add_argument("output",type=Path)
    args=cli.parse_args()
    print(json.dumps(report(json.loads(args.input.read_text(encoding="utf-8")),args.output)))
