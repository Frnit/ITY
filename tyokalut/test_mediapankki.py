"""Tarkista julkiset kuvaluettelot ja uuden numeron pohja verkkoa käyttämättä."""
import hashlib
import json
from datetime import date
from pathlib import Path
import re
import shutil
import subprocess
import sys
import tempfile
import unittest
from urllib.parse import urlparse

ROOT = Path(__file__).resolve().parents[1]


def read(path):
    return json.loads(path.read_text(encoding="utf-8"))


class Mediapankki(unittest.TestCase):
    def test_media(self):
        for info in ROOT.glob("[0-9]*/numero.json"):
            with self.subTest(numero=info.parent.name):
                folder = info.parent
                news = read(folder / "uutiset.json")
                bank = read(folder / "media.json")
                self.assertEqual(news["issue"], bank["issue"])
                self.assertEqual(read(info)["issue"], bank["issue"])
                stories = {t["id"] for t in news["items"] if not t.get("mergedInto")}
                ids, images, covered, copies = set(), set(), set(), set()
                for item in bank["items"]:
                    key = item["id"]
                    self.assertRegex(key, r"^KUV-\d{3,6}$")
                    self.assertNotIn(key, ids)
                    ids.add(key)
                    self.assertTrue(item["stories"])
                    self.assertLessEqual(set(item["stories"]), stories)
                    covered.update(item["stories"])
                    self.assertTrue(item["credit"] and item["title"])
                    date.fromisoformat(item["checked"])
                    for name in ("source", "original", "terms", "origin"):
                        if name in item:
                            url = urlparse(item[name])
                            self.assertEqual(url.scheme, "https")
                            self.assertTrue(url.hostname)
                            self.assertFalse(url.username or url.password)
                            self.assertNotIn(url.hostname, {"docs.google.com", "drive.google.com"})
                    if item["type"] == "link":
                        self.assertTrue(item["note"] and item["status"])
                        self.assertNotIn("preview", item)
                        self.assertNotIn("original", item)
                        self.assertNotIn("delivery", item)
                        continue
                    self.assertIn(item["type"], ("event", "illustration", "graphic"))
                    self.assertTrue(item["work"] and item["caption"] and item["license"] and item["terms"])
                    self.assertGreater(min(item["width"], item["height"]), 0)
                    self.assertRegex(item["sha1"], r"^[0-9a-f]{40}$")
                    if item.get("delivery") == "editorial":
                        self.assertEqual(len(item["stories"]), 1)
                        self.assertTrue(item["note"])
                        self.assertNotIn("preview", item)
                        if item["license"] == "Media Use":
                            self.assertEqual(item["format"], "jpg")
                            self.assertEqual(item["terms"], item["source"])
                            self.assertRegex(item["source"], r"^https://www\.mynewsdesk\.com/forsvarsmakten/images/[\w-]+$")
                            prefix = "https://mnd-assets.mynewsdesk.com/image/upload/fl_attachment/"
                            self.assertRegex(item["original"], "^" + re.escape(prefix) + r"[\w-]+$")
                        else:
                            self.assertEqual(item["license"], "© ICEYE · mediakäyttö")
                            self.assertEqual(item["format"], "png")
                            self.assertEqual(item["terms"], "https://www.iceye.com/newsroom/media-assets")
                            self.assertRegex(item["source"], r"^https://www\.iceye\.com/newsroom/press-releases/[\w-]+$")
                            prefix = "https://www.iceye.com/hubfs/Press_Releases/"
                            self.assertRegex(item["original"], "^" + re.escape(prefix) +
                                             r"(?:[\w.-]|%20)+\.png(?:\?hsLang=en)?$")
                        self.assertIn(prefix, (folder / "koosta/index.html").read_text(encoding="utf-8"))
                        continue
                    self.assertNotIn("delivery", item)
                    self.assertRegex(item["preview"], rf"^{key}\.(jpg|png|webp)$")
                    if item["type"] == "graphic":
                        root = f"https://frnit.github.io/ITY/{folder.name}/media/"
                        self.assertTrue(item["original"].startswith(root))
                        path = item["original"][len(root):]
                        self.assertRegex(path, r"^(kartat|grafiikka)/[A-Za-z0-9_-]+\.png$")
                        self.assertEqual(item["source"], item["original"])
                        self.assertEqual(item["preview"], key + ".png")
                        self.assertNotIn("delivery", item)
                        self.assertTrue(item["note"])
                        data = (folder / "media" / path).read_bytes()
                        self.assertEqual(hashlib.sha1(data).hexdigest(), item["sha1"])
                        self.assertEqual(data[:8], bytes.fromhex("89504e470d0a1a0a"))
                        self.assertEqual(int.from_bytes(data[16:20], "big"), item["width"])
                        self.assertEqual(int.from_bytes(data[20:24], "big"), item["height"])
                    elif urlparse(item["original"]).hostname == "d1ldvf68ux039x.cloudfront.net":
                        match = re.match(r"https://www\.dvidshub\.net/image/(\d+)/", item["source"])
                        self.assertIsNotNone(match)
                        self.assertRegex(item["original"], (
                            r"^https://d1ldvf68ux039x\.cloudfront\.net/thumbs/photos/\d{4}/"
                            + match[1] + r"/2000w_q95\.jpg$"))
                        self.assertEqual(item["license"], "Public domain")
                        self.assertEqual(item.get("notice"), "DoW")
                        self.assertEqual(item["terms"], "https://www.dvidshub.net/about/copyright")
                        self.assertEqual(item["preview"], key + ".jpg")
                        data = (folder / "media/tiedostot" / item["preview"]).read_bytes()
                        self.assertTrue(data.startswith(b"\xff\xd8\xff"))
                        self.assertEqual(hashlib.sha1(data).hexdigest(), item["sha1"])
                        copies.add(item["preview"])
                    else:
                        self.assertIn(urlparse(item["original"]).hostname, {"upload.wikimedia.org", "api.army.mil"})
                    if "U.S. " in item["credit"]:
                        self.assertEqual(item.get("notice"), "DoW")
                    images.add(item["preview"])
                self.assertEqual(images, {p.name for p in (folder / "media/kuvat").glob("*")})
                self.assertEqual(copies, {p.name for p in (folder / "media/tiedostot").glob("*")})
                # Uudessa uutisessa saa olla hetken aikaa vasta teksti.
                missing = sorted(stories - covered)
                if missing:
                    print(folder.name, "Kuvaehdokas puuttuu", ", ".join(missing))

    def test_links_and_stamps(self):
        for info in ROOT.glob("[0-9]*/numero.json"):
            for name in ("index.html", "uutiset/index.html", "koosta/index.html", "media/index.html"):
                html = (info.parent / name).read_text(encoding="utf-8")
                nav = html.split('<nav class="sections"', 1)[1].split("</nav>", 1)[0]
                self.assertEqual(nav.count("<a "), 4)
                self.assertEqual(nav.count('aria-current="page"'), 1)
                self.assertIn("Mediapankki</a>", nav)
                for asset, stamp in re.findall(r'((?:assets/)[\w.-]+\.(?:js|css))(?:\?v=(\w+))?"', html):
                    self.assertEqual(stamp, hashlib.sha256((ROOT / asset).read_bytes()).hexdigest()[:10], asset)

    def test_new_issue(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            (root / "tyokalut").mkdir()
            script = root / "tyokalut/uusi_numero.py"
            shutil.copyfile(ROOT / "tyokalut/uusi_numero.py", script)
            shutil.copytree(ROOT / "127", root / "127", ignore=shutil.ignore_patterns("kuvat", "tiedostot"))
            subprocess.run([sys.executable, str(script), "2/2027"], check=True, stdout=subprocess.PIPE)
            self.assertEqual(read(root / "227/media.json")["items"], [])
            self.assertEqual(read(root / "227/media.json")["issue"], "2/2027")
            self.assertTrue((root / "227/media/index.html").exists())
            self.assertFalse((root / "227/media/kuvat").exists())
            self.assertFalse((root / "227/media/tiedostot").exists())
            self.assertFalse((root / "index.html").exists())


if __name__ == "__main__":
    unittest.main()
