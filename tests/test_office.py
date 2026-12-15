import json
import tempfile
import unittest
import subprocess
import sys
from pathlib import Path
from pypdf import PdfReader
from reportlab.pdfgen.canvas import Canvas
from PIL import Image


class Office(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)

    def cli(self, *args, data=None):
        tool = Path(__file__).resolve().parents[1] / "catalog/scripts/office.py"
        cmd = [sys.executable, str(tool), *args]
        if data is not None:
            (self.root / "data.json").write_text(json.dumps(data), encoding="utf-8")
            cmd.extend(["--data", "data.json"])
        return json.loads(subprocess.check_output(cmd, cwd=self.root))

    def test_docx(self):
        self.cli("create","in.docx",data={"title":"Bản thử","paragraphs":["Kỳ 1"],"rows":[["Hà Nội",12]]})
        self.cli("replace","in.docx","--find","Kỳ 1","--with-text","Kỳ 2","--output","out.docx")
        self.assertEqual(self.cli("inspect","out.docx")["paragraphs"],["Bản thử","Kỳ 2","Hà Nội","12"])
        self.assertIn("Kỳ 1",self.cli("inspect","in.docx")["paragraphs"])

    def test_excel(self):
        self.cli("create","in.xlsx",data={"rows":[["Số","Tổng"],[12,"=A2*2"]]})
        self.cli("patch","in.xlsx","--output","out.xlsx","--formulas",data={"Data":{"A2":23,"B2":"=A2*3"}})
        self.assertEqual(self.cli("inspect","out.xlsx")["Data"][1],[23,"=A2*3"])
        from openpyxl import load_workbook
        self.assertEqual(load_workbook(self.root/"in.xlsx").active["B2"].data_type, "s")
        self.assertEqual(load_workbook(self.root/"out.xlsx").active["B2"].data_type, "f")

    def test_comment(self):
        from docx import Document
        self.cli("create","draft.docx",data={"paragraphs":["First draft"]})
        self.cli("comment","draft.docx","--find","draft","--with-text","OK","--output","review.docx")
        self.assertEqual(next(iter(Document(self.root/"review.docx").comments)).text,"OK")

    def test_annotate(self):
        self.cli("create","draft.pdf",data={"title":"Review"})
        self.cli("annotate","draft.pdf","--output","review.pdf",
                 data=[{"page":1,"rect":[30,50,180,80],"text":"Check total"}])
        pdf = PdfReader(self.root/"review.pdf")
        self.assertEqual(pdf.pages[0]["/Annots"][0].get_object()["/Contents"],"Check total")

    def test_slides(self):
        self.cli("create","in.pptx",data={"slides":[{"title":"One"},{"title":"Two","bullets":["Change"]}]})
        self.cli("reorder","in.pptx","--pages","2,1","--output","sorted.pptx")
        self.cli("replace","sorted.pptx","--find","Change","--with-text","Done","--output","out.pptx")
        self.assertEqual(self.cli("inspect","out.pptx")["slides"][0],["Two","Done"])

    def test_pdf(self):
        self.cli("create","in.pdf",data={"pages":[["First"],["Second"]]})
        self.cli("split","in.pdf","--pages","2","--output","second.pdf")
        self.cli("merge","second.pdf","in.pdf","--output","all.pdf")
        pages = self.cli("inspect","all.pdf")["pages"]
        self.assertEqual([p.strip() for p in pages],["Second","First","Second"])
        self.cli("render","second.pdf","--output","preview")
        with Image.open(self.root / "preview/page-1.png") as image:
            self.assertGreater(image.width, 400)

    def test_pdf_form(self):
        pdf = Canvas(str(self.root / "form.pdf"))
        pdf.acroForm.textfield(name="department",x=50,y=100,width=200,height=18)
        pdf.showPage()
        pdf.save()
        self.cli("fill","form.pdf","--output","filled.pdf",data={"department":"Sales"})
        self.assertEqual(PdfReader(self.root/"filled.pdf").get_fields()["department"]["/V"],"Sales")
