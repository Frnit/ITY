"""Vaihda julkinen etusivu hyväksytyn numeron uutisluonnoksiin.

Aja repon juuressa vain, kun etusivun vaihdosta on päätetty:
    python3 tyokalut/vaihda_numero.py 2/2027

Julkaise muuttunut index.html. Numeron oman kansion etusivu pysyy
lähdetaulukkona. Uuden numeron luominen tai keruun aloitus ei vaihda etusivua.
"""
import argparse
import json
from pathlib import Path
import re


def activate(root, issue):
    if not re.fullmatch(r"[1-9]/20[0-9]{2}", issue):
        raise ValueError("Anna numero muodossa 2/2027.")
    code = issue.replace("/20", "")
    target = root / code
    # Tarkista lukusivun tarvitsemat tiedostot ennen nykyisen ohjauksen muutosta.
    if not (target / "uutiset/index.html").is_file():
        raise ValueError(f"Numerolta {issue} puuttuu uutisluonnosten sivu.")
    settings = json.loads((target / "numero.json").read_text(encoding="utf-8"))
    news = json.loads((target / "uutiset.json").read_text(encoding="utf-8"))
    if any(not isinstance(obj, dict) or obj.get("issue") != issue for obj in (settings, news)):
        raise ValueError("Numeron asetukset tai uutiset kuuluvat eri numeroon.")
    if not isinstance(news.get("items"), list) or not (news["items"] or settings.get("waiting")):
        raise ValueError("Uutisluonnokset tai valmisteilla olevan numeron odotusteksti puuttuvat.")

    url = f"./{code}/uutiset/"
    html = (
        '<!doctype html><html lang="fi"><head><meta charset="utf-8">'
        '<meta name="robots" content="noindex,nofollow,noarchive">'
        '<meta name="referrer" content="no-referrer">'
        f'<meta http-equiv="refresh" content="0;url={url}">'
        f'<title>Uutisluonnokset · ITY {issue}</title></head>'
        f'<body><a href="{url}">Avaa ITY {issue} -uutisluonnokset</a></body></html>' "\n"
    )
    page = root / "index.html"
    if page.read_bytes() != html.encode("utf-8"):
        page.write_text(html, encoding="utf-8", newline="\n")
    return url


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("numero", help="esimerkiksi 2/2027")
    args = parser.parse_args()
    try:
        destination = activate(Path(__file__).resolve().parent.parent, args.numero)
    except (OSError, ValueError) as error:
        parser.error(str(error))
    print(f"Etusivun kohde on {destination}")
