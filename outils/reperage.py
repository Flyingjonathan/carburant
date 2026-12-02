#!/usr/bin/env python3
"""Reperage ponctuel : liste les stations carbu.com (id, nom, adresse, prix) pour des communes donnees."""
import re, sys, json, urllib.request
UA = {"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36",
      "Accept-Language": "fr-BE,fr;q=0.9"}
def get(url):
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=60) as r:
        return r.read().decode("utf-8", "replace")
communes = sys.argv[1].split(",")
carb = sys.argv[2] if len(sys.argv) > 2 else "E10"
idx = get("https://carbu.com/belgique/index.php/meilleurs-prix/Liege/BE_lg/1")
liens = set(re.findall(r'liste-stations-service/[A-Z0-9_]+/([^/"]+)/(\d{4})/(BE_lg_\d+)', idx))
print("communes trouvees:", len(liens))
for c in communes:
    m = [l for l in liens if l[0].lower().replace("-", "") == c.lower().replace("-", "")]
    print("==", c, m)
    for nom, cp, code in m[:1]:
        url = f"https://carbu.com/belgique//index.php/liste-stations-service/{carb}/{nom}/{cp}/{code}"
        html = get(url)
        print("URL", url)
        blocs = re.findall(r'<[^>]*data-id="(\d+)"[^>]*>', html)
        tags = re.findall(r'(<[^>]*data-id="\d+"[^>]*>)', html)
        if tags:
            print("EXEMPLE", tags[0][:600])
        for t in tags:
            attrs = dict(re.findall(r'data-([a-z]+)="([^"]*)"', t))
            print(json.dumps({k: attrs.get(k) for k in ("id","name","fuelname","price","address","city","postalcode","distance","lat","lng")}, ensure_ascii=False))
