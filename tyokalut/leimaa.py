"""Päivitä sivujen CSS- ja JS-viittauksiin tiedoston sisällöstä laskettu versio.

Aja repon juuressa aina, kun jokin assets-kansion tiedosto muuttuu:
    python3 tyokalut/leimaa.py
Ilman uutta versiota selain voi yhdistää uuden sivun välimuistissa olevaan vanhaan koodiin.
"""
import hashlib
import re
from pathlib import Path

root = Path(__file__).resolve().parent.parent
pattern = re.compile(r'((?:href|src)="(?:\.\./)+(assets/[\w.-]+\.(?:css|js)))(?:\?v=\w+)?"')


def stamp(match):
    digest = hashlib.sha256((root / match[2]).read_bytes()).hexdigest()[:10]
    return f'{match[1]}?v={digest}"'


for page in sorted(root.glob("[0-9]*/**/index.html")):
    old = page.read_text(encoding="utf-8")
    new = pattern.sub(stamp, old)
    if new != old:
        page.write_text(new, encoding="utf-8", newline="\n")
        print("Päivitetty", page.relative_to(root))
