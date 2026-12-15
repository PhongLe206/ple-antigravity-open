import json
import tempfile
from pathlib import Path
from unittest import TestCase
from catalog.scripts.workspace import transform, reader


class Workspace(TestCase):
    def test_markup(self):
        body = reader("# Tiếng Việt\n<script>alert(1)</script>\n~~~\n# hidden\n~~~")
        self.assertNotIn("<script>", body)
        self.assertEqual(body.count('id="chapter-'), 1)
        self.assertIn("Tiếng Việt", body)

    def test_tasks(self):
        with tempfile.TemporaryDirectory() as root:
            plan = Path(root)/"plan.md"
            plan.write_text("- [x] build\n- [ ] verify\n", encoding="utf-8")
            self.assertEqual(json.loads(transform("progress",plan)),dict(total=2,done=1,pending=["verify"]))
            self.assertEqual(json.loads(transform("context",plan))["lines"],2)

    def test_project(self):
        root = Path(__file__).resolve().parents[1]
        self.assertIn("core/paths.mjs",transform("graph",root))
        self.assertIn("README.md",transform("index",root))
