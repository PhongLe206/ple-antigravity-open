"""Advanced document utilities. Keep originals and create new outputs."""
from pathlib import Path
import argparse
import json
from html.parser import HTMLParser


def errors(file):
    from openpyxl import load_workbook
    book=load_workbook(file,data_only=True,read_only=True)
    try:
        return [{"sheet":ws.title,"cell":c.coordinate,"error":c.value}
                for ws in book for row in ws for c in row if c.data_type=="e"]
    finally:
        book.close()


def track(file,dest,old,new,author):
    from docx import Document
    from docx.oxml import OxmlElement
    from docx.oxml.ns import qn
    from datetime import datetime,timezone
    from copy import deepcopy
    doc=Document(file)
    if not old or new is None:
        raise ValueError("Supply --find and --replace")
    ids=[int(i) for i in doc.element.xpath("//@w:id") if str(i).isdigit()]
    rid=max([0,*ids])
    count=0
    for p in doc.paragraphs:
        for r in p.runs:
            if old not in r.text or any(c.tag not in (qn("w:t"),qn("w:rPr")) for c in r._r):
                continue
            node=r._r
            parts=r.text.split(old)
            for i,segment in enumerate(parts):
                if i:
                    for tag,value in [("del",old),("ins",new)]:
                        if not value:
                            continue
                        rid+=1
                        edit=OxmlElement("w:"+tag)
                        for k,v in {"id":str(rid),"author":author,"date":datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")}.items():
                            edit.set(qn("w:"+k),v)
                        run=deepcopy(node)
                        run.text=value
                        if tag=="del":
                            for t in run.xpath("./w:t"):
                                t.tag=qn("w:delText")
                        edit.append(run)
                        node.addprevious(edit)
                    count+=1
                if segment:
                    run=deepcopy(node)
                    run.text=segment
                    node.addprevious(run)
            node.getparent().remove(node)
    if not count:
        raise ValueError("No single-run match in body paragraphs")
    doc.save(dest)
    return {"changes":count}


class SlideOutline(HTMLParser):
    def __init__(self):
        super().__init__()
        self.slides=[]
        self.tag=None

    def handle_starttag(self,tag,attrs):
        if tag in ("h1","h2","p","li"):
            self.tag=tag
            self.text=""

    def handle_data(self,data):
        if self.tag:
            self.text+=data

    def handle_endtag(self,tag):
        if tag==self.tag:
            if tag in ("h1","h2"):
                self.slides.append([self.text.strip()])
            elif self.slides:
                self.slides[-1].append(self.text.strip())
            self.tag=None


def deck(file,dest):
    from pptx import Presentation
    outline=SlideOutline()
    outline.feed(file.read_text(encoding="utf-8"))
    slides=Presentation()
    if not outline.slides:
        raise ValueError("Use h1 or h2 for each slide")
    for title,*bullets in outline.slides:
        slide=slides.slides.add_slide(slides.slide_layouts[1])
        slide.shapes.title.text=title
        slide.placeholders[1].text="\n".join(bullets)
    slides.save(dest)
    return {"slides":len(outline.slides)}


def pdf_fields(file):
    from pypdf import PdfReader
    result=[]
    for n,page in enumerate(PdfReader(file).pages,1):
        l,b,r,t=map(float,page.cropbox)
        for ref in page.get("/Annots",[]):
            obj=ref.get_object()
            if obj.get("/Subtype")!="/Widget":
                continue
            rect=list(map(float,obj["/Rect"]))
            x,y,u,v=rect
            result.append(dict(page=n,name=obj.get("/T"),rect=rect,inside=l<=x<u<=r and b<=y<v<=t))
    return result


def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("action",choices=["track","errors","slides","fields","tables","thumbnails"])
    p.add_argument("file",type=Path)
    p.add_argument("--output",type=Path)
    p.add_argument("--find")
    p.add_argument("--replace")
    p.add_argument("--author",default="Ple Editor")
    a=p.parse_args()
    if a.action=="errors":
        return errors(a.file)
    if a.action=="fields":
        return pdf_fields(a.file)
    if a.action=="tables":
        import pdfplumber
        with pdfplumber.open(a.file) as pdf:
            return [page.extract_tables() for page in pdf.pages]
    if not a.output or a.output.exists() or a.output.is_symlink():
        p.error("Specify unused --output")
    if a.action=="track":
        return track(a.file,a.output,a.find,a.replace,a.author)
    if a.action=="slides":
        return deck(a.file,a.output)
    if a.action=="thumbnails":
        import tempfile
        import pypdfium2
        from office import convert
        with tempfile.TemporaryDirectory() as folder:
            path=Path(folder)/"slides.pdf"
            if a.file.suffix==".pptx":
                convert(a.file,path)
            elif a.file.suffix==".pdf":
                path=a.file
            else:
                p.error("Expected PPTX or PDF")
            a.output.mkdir()
            with pypdfium2.PdfDocument(str(path)) as pdf:
                for i in range(len(pdf)):
                    pdf[i].render(scale=.55).to_pil().save(a.output/f"{i+1:03}.png")
                return {"pages":len(pdf)}


if __name__=="__main__":
    print(json.dumps(main(),indent=2))
