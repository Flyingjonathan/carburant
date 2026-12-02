#!/usr/bin/env python3
"""Reperage ponctuel : stations carbu.com (id, nom, adresse, coordonnees, prix) autour de communes donnees.
Argument 1 : communes 'Nom/CP/BE_lg_xxx' ou simple nom (cherche le code sur la page des meilleurs prix)."""
import re, sys, json, html as H, urllib.request
UA = {"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36",
      "Accept-Language": "fr-BE,fr;q=0.9"}
def get(url):
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=60) as r:
        return r.read().decode("utf-8", "replace")
carb = sys.argv[2] if len(sys.argv) > 2 else "E10"
idx = get("https://carbu.com/belgique/index.php/meilleurs-prix/Liege/BE_lg/1")
for mot in ("Welkenraedt", "Aubel", "Thimister", "Plombi", "Lontzen", "Dalhem"):
    print("LIENS", mot, sorted(set(re.findall(r'href="([^"]*%s[^"]*)"' % mot, idx)))[:5])
vus = {}
for c in sys.argv[1].split(","):
    if "/" not in c:
        continue
    url = f"https://carbu.com/belgique//index.php/liste-stations-service/{carb}/{c}"
    page = get(url)
    print("URL", url, len(page))
    for m in re.finditer(r'data-id="(\d+)"', page):
        i = m.group(1)
        bloc = page[max(0, m.start() - 300): m.start() + 3000]
        attrs = {}
        for k, v in re.findall(r'data-([a-z]+)="([^"]*)"', page[m.start(): m.start() + 3500]):
            attrs.setdefault(k, v)
        if not attrs.get("price"):
            continue
        if i not in vus:
            texte = re.sub(r"\s+", " ", H.unescape(re.sub(r"<[^>]+>", " ", page[m.start(): m.start() + 2500])))
            vus[i] = {"id": i, "name": attrs.get("name"), "fuel": attrs.get("fuelname"), "price": attrs.get("price"),
                      "lat": attrs.get("lat"), "lng": attrs.get("lng"), "address": attrs.get("address"), "link": attrs.get("link")}
print("BRUT", page[page.find('data-id='):page.find('data-id=')+1500].replace("\n"," ")) if False else None
for v in vus.values():
    print("STATION", json.dumps(v, ensure_ascii=False))
