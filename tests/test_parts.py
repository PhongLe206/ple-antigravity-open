import sqlite3
from contextlib import closing
import tempfile
from unittest import TestCase
from pathlib import Path
from zipfile import ZipFile
from docx import Document
from pptx import Presentation
from openpyxl import Workbook
from catalog.scripts.parts import execute
from catalog.scripts.fieldwork import search, design, db_action


class Tools(TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)

    def test_roundtrip(self):
        for ext,doc in ((".docx",Document()),(".pptx",Presentation()),(".xlsx",Workbook())):
            src = self.root/("src"+ext)
            dest = self.root/("dest"+ext)
            parts = self.root/("parts-"+ext[1:])
            doc.save(src)
            result = execute("unpack",src,parts)
            self.assertEqual(result, execute("pack",parts,dest))
            self.assertEqual(result, execute("validate",dest))

    def test_reject_escape(self):
        src = self.root/"bad.docx"
        with ZipFile(src,"w") as z:
            z.writestr("../outside","invalid")
        with self.assertRaises(ValueError):
            execute("unpack",src,self.root/"parts")
        self.assertFalse((self.root/"outside").exists())

    def test_design(self):
        page = design(dict(name="<sample>",background="#FFFFFF",text="#000000",accent="#124422"))
        self.assertIn("21.00",page)
        self.assertNotIn("<sample>",page)

    def test_search(self):
        (self.root/"one.md").write_text("hello world")
        self.assertEqual(search(self.root,"world"),[(1,"one.md")])

    def test_database(self):
        src,dest = self.root/"in.db",self.root/"out.db"
        with closing(sqlite3.connect(src)) as conn:
            conn.execute("CREATE TABLE fixture(n INTEGER)")
        result = db_action("db-migrate",src,dest,"ALTER TABLE fixture ADD COLUMN name TEXT")
        self.assertEqual(result,[("ok",)])
        for path,count in [(src,1),(dest,2)]:
            with closing(sqlite3.connect(path)) as conn:
                self.assertEqual(len(list(conn.execute("PRAGMA table_info(fixture)"))),count)
