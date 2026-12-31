"""Luo uudelle numerolle kansio, sivut ja tyhjä aineisto uusimman numeron pohjalta.

Aja repon juuressa, esimerkiksi:
    python3 tyokalut/uusi_numero.py 2/2027
Tarkista sen jälkeen kansion numero.json: merkkitavoite, uutisten määrä, otsikko ja ingressi.
Pohjan luonti ei vaihda etusivua. Kun vaihto on hyväksytty, ohjaa etusivu
uuden numeron uutisluonnoksiin ja julkaise muuttunut index.html:
    python3 tyokalut/vaihda_numero.py 2/2027
"""
import json
import re
import sys
from datetime import date
from pathlib import Path

root = Path(__file__).resolve().parent.parent
pages = ["index.html", "uutiset/index.html", "koosta/index.html", "media/index.html"]


def read(path):
    return json.loads(path.read_text(encoding="utf-8"))


def write(path, data):
    path.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n", encoding="utf-8", newline="\n")


def age(path):
    number, year = read(path)["issue"].split("/")
    return int(year), int(number)


if len(sys.argv) != 2 or not re.fullmatch(r"[1-9]/20\d\d", sys.argv[1]):
    sys.exit("Anna numero muodossa 2/2027.")
issue = sys.argv[1]
target = root / issue.replace("/20", "")
if target.exists():
    sys.exit(f"Kansio {target.name} on jo olemassa.")
source = max(root.glob("[0-9]*/numero.json"), key=age).parent
old = read(source / "numero.json")

for page in pages:
    copy = target / page
    copy.parent.mkdir(parents=True, exist_ok=True)
    copy.write_bytes((source / page).read_bytes())

write(target / "numero.json", {
    **old,
    "issue": issue,
    "lead": "",
    "waiting": f"Numeron {issue} tiedonkeruu alkaa, kun numeron {old['issue']} keruu on päättynyt.",
})
start = {"issue": issue, "updated": date.today().isoformat()}
sources = read(source / "lahteet.json")
write(target / "lahteet.json", {**start, "subjects": sources["subjects"], "types": sources["types"],
                                "entries": [], "sources": {}})
write(target / "tiivistelmat.json", {**start, "items": []})
write(target / "uutiset.json", {**start, "items": []})
write(target / "media.json", {**start, "items": []})
print(f"Luotu kansio {target.name} numeron {old['issue']} pohjalta.")
print(f"Etusivu säilyi ennallaan. Hyväksytty vaihto: python3 tyokalut/vaihda_numero.py {issue}")
