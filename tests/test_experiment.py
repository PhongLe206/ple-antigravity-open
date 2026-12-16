from catalog.scripts import experiment,knowledge
import sqlite3
from pathlib import Path
import tempfile
import unittest


class Experiments(unittest.TestCase):
    def test_order(self):
        data=experiment.optimize([2,1,3],lambda val,i:val+i)
        self.assertEqual(data["best"]["params"],1)
        self.assertEqual(data["baseline"]["median"],3)
        self.assertRaises(ValueError,experiment.optimize,[0],lambda val,i:float("nan"))

    def test_graph(self):
        with tempfile.TemporaryDirectory() as d:
            src=Path(d)/"guide.md"
            src.write_text("# Intro\n[Sample](sample.py)")
            conn=sqlite3.connect(":memory:")
            try:
                knowledge.create(conn,[src])
                out=knowledge.query(conn,"sample")
                self.assertEqual(out["matches"][0][0],str(src))
                self.assertEqual(out["edges"][0][2],"sample.py")
            finally:
                conn.close()
