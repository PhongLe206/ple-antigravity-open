import json
from pathlib import Path
import tempfile
import unittest
from zipfile import ZipFile

from catalog.scripts import flow, studio, devtools, author, docplus, connect


class VersionTwo(unittest.TestCase):
    def setUp(self):
        t=tempfile.TemporaryDirectory()
        self.addCleanup(t.cleanup)
        # macOS exposes the system temporary directory via /var -> /private/var.
        self.root=Path(t.name).resolve()

    def test_linked_state(self):
        # Exercise the refusal even on Windows hosts without symlink privileges.
        from unittest.mock import patch
        state=self.root/"state.json"
        with patch.object(Path,"is_symlink",return_value=True):
            with self.assertRaisesRegex(ValueError,"linked state directory"):
                with flow.transaction(state):
                    self.fail("A linked directory was accepted")
        self.assertFalse(state.exists())

    def test_resume(self):
        s=flow.build("auto","Fix a bug")
        self.assertEqual(s["route"],"fix")
        flow.advance(s,"assign","QA",owner="Le")
        flow.advance(s,"block","missing input")
        self.assertRaises(ValueError,flow.advance,s,"done","ok")
        flow.advance(s,"resume","received")
        flow.advance(s,"done","reproduced")
        file=self.root/"state.json"
        with flow.transaction(file):
            flow.save(file,s)
        self.assertEqual(json.loads(file.read_text())["steps"][0]["owner"],"Le")

    def test_review_gate(self):
        s=flow.build("ship","release")
        flow.advance(s,"done","ok")
        self.assertRaises(ValueError,flow.advance,s,"done","ok")
        flow.advance(s,"done","reviewed",True)
        self.assertEqual(s["steps"][2]["task"],"journal")

    def test_votes(self):
        self.assertEqual(flow.panel("example",{})["decision"],"pending")
        votes={x:dict(vote="accept",reason="checked") for x in flow.PANEL}
        self.assertEqual(len(votes),5)
        self.assertEqual(flow.panel("example",votes)["decision"],"accept")
        votes["quality"]["vote"]="revise"
        self.assertEqual(flow.panel("example",votes)["decision"],"revise")

    def test_compare(self):
        root=Path(__file__).resolve().parents[1]
        self.assertIn("core/registry.mjs",flow.compare(root,root,"buildRegistry")["shared_paths"])

    def test_package(self):
        folder=self.root/"agk-demo"
        folder.mkdir()
        (folder/"SKILL.md").write_text("---\nname: agk-demo\ndescription: A sample procedure\n---\nDo this.")
        (folder/".env").write_text("unused")
        file=self.root/"skill.zip"
        author.package(folder,file)
        with ZipFile(file) as z:
            self.assertEqual(z.namelist(),["agk-demo/SKILL.md"])

    def test_metrics(self):
        result=author.evaluate([{"query":"yes","should_trigger":True},{"query":"no","should_trigger":False}],lambda x:True)
        self.assertEqual(result["precision"],0.5)

    def test_db_preview(self):
        cmd=devtools.command("pg-backup","example",self.root/"data",[])
        self.assertEqual(cmd[0],"pg_dump")
        self.assertIn("--archive=",devtools.command("mongo-backup","example",self.root/"data",[])[-1])
        self.assertRaises(ValueError,devtools.command,"pg-restore","example",self.root/"absent",[])

    def test_web_report(self):
        r={"suites":[{"specs":[{"title":"demo","tests":[{"status":"flaky","results":[{"duration":1},{"duration":2}]}]}]}]}
        self.assertEqual(devtools.playwright_report(r)["flaky"],1)

    def test_model_endpoints(self):
        for _,url in connect.MODELS.values():
            connect.validate_url(url)
        self.assertRaises(ValueError,connect.validate_url,"file:///example")

    def test_gallery(self):
        from PIL import Image
        file=self.root/"example.png"
        Image.new("RGB",(10,10)).save(file)
        page=studio.showcase("<script>",[file],"finance")
        self.assertIn("data:image/png;base64,",page)
        self.assertNotIn("<script>",page)
        self.assertIn("85 mm",studio.brief("education","product","book")["prompt"])

    def test_word_revisions(self):
        from docx import Document
        file=self.root/"old.docx"
        out=self.root/"new.docx"
        doc=Document()
        doc.add_paragraph("Unit one")
        doc.save(file)
        self.assertEqual(docplus.track(file,out,"one","two","QA")["changes"],1)
        with ZipFile(out) as z:
            xml=z.read("word/document.xml")
            self.assertIn(b"<w:ins ",xml)
            self.assertIn(b"<w:delText>one",xml)

    def test_excel_errors(self):
        from openpyxl import Workbook
        book=Workbook()
        book.active["B3"]="#DIV/0!"
        file=self.root/"test.xlsx"
        book.save(file)
        self.assertEqual(docplus.errors(file)[0]["cell"],"B3")

    def test_html_deck(self):
        from pptx import Presentation
        src=self.root/"a.html"
        src.write_text("<h1>Topic</h1><p>First</p><h2>Finish</h2>")
        deck=self.root/"a.pptx"
        docplus.deck(src,deck)
        self.assertEqual(Presentation(deck).slides[1].shapes.title.text,"Finish")
