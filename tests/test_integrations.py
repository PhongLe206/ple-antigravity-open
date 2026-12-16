import json
from pathlib import Path
import subprocess
import tempfile
import sys
import unittest
from catalog.scripts import reader,report
from docx import Document


class Integrations(unittest.TestCase):
    def setUp(self):
        t=tempfile.TemporaryDirectory()
        self.addCleanup(t.cleanup)
        self.root=Path(t.name)

    def test_mcp(self):
        folder=Path(__file__).resolve().parent
        cases=self.root/"cases.json"
        cases.write_text(json.dumps([{"arguments":{"name":"Ple"},"contains":"Hello Ple"}]))
        cmd=[sys.executable,"-B",str(folder.parent/"catalog/scripts/connect.py"),"mcp","--apply",
             "--server",sys.executable,"--arg",str(folder/"mcp_sample.py"),"--tool","greet","--input",str(cases)]
        result=json.loads(subprocess.check_output(cmd,timeout=60))
        self.assertTrue(result[0]["ok"])

    def test_reader(self):
        page=self.root/"one.md"
        page.write_text("# Title\n<script>hidden</script>")
        self.assertIsNone(reader.page([page],"/../"))
        self.assertNotIn("<script>",reader.page([page],"/"))

    def test_report(self):
        out=self.root/"demo.docx"
        summary=report.report(dict(title="Review",summary="Sample",findings=[dict(severity="low",
            observation="Gap",evidence="Event",action="Verify",owner="Team")]),out)
        self.assertEqual(summary["low"],1)
        self.assertEqual(Document(out).tables[0].cell(1,4).text,"Team")
