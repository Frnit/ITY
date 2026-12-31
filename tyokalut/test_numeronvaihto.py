"""Aja repon juuressa: python3 tyokalut/test_numeronvaihto.py"""
import json
from pathlib import Path
import tempfile
import unittest

from vaihda_numero import activate


class Numeronvaihto(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.home = self.root / "index.html"
        self.home.write_text("Nykyinen etusivu", encoding="utf-8")

    def make_issue(self, issue):
        folder = self.root / issue.replace("/20", "")
        (folder / "uutiset").mkdir(parents=True)
        (folder / "uutiset/index.html").touch()
        (folder / "numero.json").write_text(json.dumps({"issue": issue, "waiting": "Tulossa"}))
        (folder / "uutiset.json").write_text(json.dumps({"issue": issue, "items": []}))
        return folder

    def test_change_and_repeat(self):
        for issue, code in [("2/2027", "227"), ("4/2027", "427"), ("1/2028", "128")]:
            self.make_issue(issue)
            activate(self.root, issue)
            html = self.home.read_text(encoding="utf-8")
            self.assertIn(f'content="0;url=./{code}/uutiset/"', html)
            self.assertIn(f'href="./{code}/uutiset/"', html)
            self.assertIn(f"ITY {issue}", html)
            self.assertIn("noindex", html)
            activate(self.root, issue)
            self.assertEqual(html, self.home.read_text(encoding="utf-8"))

    def test_invalid_target_keeps_home(self):
        folder = self.make_issue("2/2027")
        (folder / "uutiset.json").write_text('{"issue":"1/2027","items":[]}')
        for issue in ("../", "2/27", "3/2027", "2/2027"):
            with self.assertRaises(ValueError):
                activate(self.root, issue)
            self.assertEqual(self.home.read_text(encoding="utf-8"), "Nykyinen etusivu")


if __name__ == "__main__":
    unittest.main()
