#!/usr/bin/env python3
"""Releve quotidien du prix de la Super 95 (E10) entre Dalhem et Henri-Chapelle (VW T-Roc).

Meme principe que scrape.py (Super 95 Waremme-Herstal) : lit deux pages de liste
de carbu.com, garde les pompes suivies et ecrit :
  - prix_troc.json       : petit fichier lu par bOS (ComfortClick)
  - historique_troc.json : un resume par jour (min, max, moyenne)
  - data_troc.json       : detail par pompe et par jour
"""
import json
import re
import sys
import urllib.request
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo

RESERVOIR_L = 50  # VW T-Roc essence (traction avant : 50 L)
VEHICULE = "VW T-Roc"
CARBURANT = "Super 95 (E10)"
PAGES = [
    "https://carbu.com/belgique//index.php/liste-stations-service/E10/Dalhem/4607/BE_lg_1058",
    "https://carbu.com/belgique//index.php/liste-stations-service/E10/Herve/4650/BE_lg_1079",
    "https://carbu.com/belgique//index.php/liste-stations-service/E10/Aubel/4880/BE_lg_1169",
    "https://carbu.com/belgique//index.php/liste-stations-service/E10/Welkenraedt/4840/BE_lg_1150",
    "https://carbu.com/belgique//index.php/liste-stations-service/E10/Baelen/4837/BE_lg_1148",
]
# id carbu.com, zone, nom, adresse (dans l'ordre du trajet)
POMPES = [
    ("863", "Visé", "Lukoil Visé", "Rue de Jupille 15, 4600 Visé"),
    ("2754", "Visé", "TotalEnergies Visé", "Rue de Maastricht 86, 4600 Visé"),
    ("324", "Visé", "Q8 Visé", "Rue de Berneau 83, 4600 Visé"),
    ("1881", "Fouron", "Q8 Fouron-le-Comte", "Rue du Sacristain 2, 3798 Fouron-le-Comte"),
    ("2755", "Barchon", "TotalEnergies Barchon", "Rue Lieutenant Jungling 1, 4671 Barchon"),
    ("20332", "Barchon", "L'Express Carburants Barchon", "Rue de la Paix 1, 4671 Barchon"),
    ("3293", "Melen", "Gilops Melen", "Rue de la Clef 46, 4633 Melen"),
    ("21315", "Melen", "TotalEnergies Melen", "Rue de la Clef 49, 4633 Melen"),
    ("2048", "E40", "Shell Heuseux Nord (E40 vers Liège)", "Autoroute E40 dir. Liège, 4632 Cérexhe-Heuseux"),
    ("3705", "E40", "Shell Heuseux Sud (E40 vers Aix)", "Autoroute E40 dir. Aix, 4632 Cérexhe-Heuseux"),
    ("2728", "Soumagne", "Q8 Soumagne", "Avenue de la Résistance 553, 4630 Soumagne"),
    ("2386", "Soumagne", "Esso Soumagne", "Avenue de la Résistance 433, 4630 Soumagne"),
    ("4194", "Battice", "DATS 24 Battice", "Outre-Cour 37, 4651 Battice"),
    ("2380", "Battice", "TotalEnergies Charlemagne", "Outre-Cour 128, 4651 Battice"),
    ("325", "Battice", "TotalEnergies Battice", "Rue de Herve 122, 4651 Battice"),
    ("3913", "Thimister", "Q8 / AS24 Thimister", "Chemin de Xhénorie 1, 4890 Thimister"),
    ("3898", "Aubel", "TotalEnergies Aubel", "Rue de Battice 132, 4880 Aubel"),
    ("1586", "Welkenraedt", "TotalEnergies Welkenraedt", "Rue Mitoyenne 903, 4840 Welkenraedt"),
    ("1992", "Baelen", "Shell Express Baelen", "Rue Mitoyenne 37, 4837 Baelen"),
    ("2336", "Baelen", "TotalEnergies Baelen", "Route de Dolhain 39, 4837 Baelen"),
    ("2337", "Baelen", "Texaco Membach", "Rue de la Station 2, 4837 Baelen"),
    ("18999", "Membach", "G&V Membach", "Rue Mitoyenne 325, 4837 Membach"),
    ("1159", "Lontzen", "Esso Express Lontzen", "Rue Mitoyenne 296, 4710 Lontzen"),
    ("20217", "Lontzen", "Q8 Easy Lontzen", "Rue Mitoyenne 916, 4710 Lontzen"),
    ("19973", "Lontzen", "IDS Lontzen", "Rue Mitoyenne 914, 4710 Lontzen"),
    ("3820", "Gemmenich", "Q8 Gemmenich", "Rue de Terstraeten 106, 4851 Gemmenich"),
]
# Nom court par pompe, pour les lignes du classement affichees dans bOS
COURT = {
    "863": "Lukoil", "2754": "TotalEnergies", "324": "Q8", "1881": "Q8", "2755": "TotalEnergies",
    "20332": "L'Express", "3293": "Gilops", "21315": "TotalEnergies", "2048": "Shell (E40)", "3705": "Shell (E40)",
    "2728": "Q8", "2386": "Esso", "4194": "DATS 24", "2380": "TotalEnergies", "325": "TotalEnergies",
    "3913": "Q8 / AS24", "3898": "TotalEnergies", "1586": "TotalEnergies", "1992": "Shell Express",
    "2336": "TotalEnergies", "2337": "Texaco", "18999": "G&V", "1159": "Esso Express", "20217": "Q8 Easy",
    "19973": "IDS", "3820": "Q8",
}


def adresse_courte(adresse):
    a = re.sub(r",\s*\d{4}\s+", ", ", adresse)
    for long, court in (("Autoroute E40 Bruxelles-Liège", "Aire E40 vers Liège"), ("Chaussée", "Chée"),
                        ("Boulevard", "Bd"), ("Edouard", "E.")):
        a = a.replace(long, court)
    return a


TAG = re.compile(r'data-id="(\d+)"[^>]*?data-fuelname="([^"]*)"[^>]*?data-price="([0-9.]+)"', re.S)



def telecharger(req, essais=5):
    """carbu.com refuse parfois les serveurs GitHub (erreur ou page vide) : on réessaie avec une pause croissante."""
    import time
    derniere = None
    for n in range(essais):
        try:
            with urllib.request.urlopen(req, timeout=60) as rep:
                html = rep.read().decode("utf-8", "replace")
            if "data-price" in html or "/station/" in html:
                return html
            derniere = "page sans prix (%d octets)" % len(html)
        except Exception as e:  # HTTP 403/429/5xx, délai dépassé…
            derniere = repr(e)
        print("essai %d/%d : %s" % (n + 1, essais, derniere), file=sys.stderr)
        time.sleep(30 * (n + 1))
    print("abandon : " + str(derniere), file=sys.stderr)
    return ""


def _texte(fragment):
    """HTML -> texte simple (balises retirées, entités décodées, espaces réduits)."""
    import html as _h
    t = re.sub(r"<script.*?</script>|<style.*?</style>", " ", fragment, flags=re.S | re.I)
    t = re.sub(r"<[^>]+>", " ", t)
    return re.sub(r"\s+", " ", _h.unescape(t)).strip()


ATTR = re.compile(r'<[^>]*\bdata-id="(\d+)"[^>]*>', re.S)
LIEN = re.compile(r'/station/[^"\'\s<>]+?/\d{4}/(\d+)\b')
PRIX_TXT = re.compile(r"([A-Za-z][^€]{0,60}?)\s+(\d[,.]\d{3})\s*€")
NOMS = re.compile(r"(Super\s*9[58][^\d€]{0,4}\(E\d+\)|Diesel\s*\(B\d+\)|Diesel\+?|LPG|CNG|AdBlue)", re.I)


def extraire(html):
    """Renvoie [(id, carburant, prix)] trouvés sur une page de liste carbu.com.
    1) ancienne forme : attributs data-id / data-fuelname / data-price (dans n'importe quel ordre) ;
    2) forme actuelle : lien /station/<marque>/<ville>/<cp>/<id> suivi du texte « Super 95 (E10) 1,629 €/L »."""
    sortie, vus = [], set()
    for m in ATTR.finditer(html):
        balise = m.group(0)
        p = re.search(r'data-price="([0-9.]+)"', balise)
        if not p:
            continue
        f = re.search(r'data-fuelname="([^"]*)"', balise)
        sortie.append((m.group(1), f.group(1) if f else "", float(p.group(1))))
        vus.add(m.group(1))
    liens = list(LIEN.finditer(html))
    for k, m in enumerate(liens):
        ident = m.group(1)
        if ident in vus:
            continue
        fin = liens[k + 1].start() if k + 1 < len(liens) else m.end() + 6000
        bloc = _texte(html[m.end():min(fin, m.end() + 6000)])
        for lib, val in PRIX_TXT.findall(bloc):
            noms = NOMS.findall(lib)
            lib = re.sub(r"\s+", " ", noms[-1]) if noms else lib.strip(" :-|·")
            sortie.append((ident, lib, float(val.replace(",", "."))))
            vus.add(ident)
            break
    print("lecture : %d prix (%d par attributs, %d liens station)" % (len(sortie), len(sortie) - sum(1 for x in sortie if x[0] in {l.group(1) for l in liens}), len(liens)), file=sys.stderr)
    if not sortie:
        i = html.find("/station/")
        try:
            Path(__file__).parent.joinpath("journal").mkdir(exist_ok=True)
            Path(__file__).parent.joinpath("journal", Path(__file__).stem + "-extrait.txt").write_text(
                "taille page %d, premier lien station a %d\n" % (len(html), i) + html[max(0, i - 600):i + 1400], "utf-8")
        except Exception:
            pass
    return sortie


def lire_prix():
    """Renvoie {id: prix} pour toutes les pompes trouvees sur les pages de liste."""
    prix = {}
    for url in PAGES:
        req = urllib.request.Request(url, headers={
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36",
            "Accept-Language": "fr-BE,fr;q=0.9",
        })
        html = telecharger(req)
        for ident, carburant, valeur in extraire(html):
            if carburant.strip() == CARBURANT and ident not in prix:
                prix[ident] = float(valeur)
    return prix


def depuis(date_veille, maintenant):
    """'depuis hier' ou 'depuis le 25/11' selon l'ecart reel avec le releve precedent."""
    if not date_veille:
        return "depuis le dernier relevé"
    d = datetime.strptime(date_veille, "%Y-%m-%d").date()
    if (maintenant.date() - d).days == 1:
        return "depuis hier"
    return "depuis le " + d.strftime("%d/%m")


def construire(prix, veille, maintenant, date_veille=None):
    """Construit le contenu de prix.json. veille = {id: prix} du dernier jour different."""
    pompes = []
    for ident, zone, nom, adresse in POMPES:
        if ident not in prix:
            continue
        p = round(prix[ident], 3)
        variation = round(p - veille[ident], 3) if ident in veille else 0.0
        pompes.append({"id": ident, "zone": zone, "nom": nom, "adresse": adresse,
                       "prix": p, "plein": round(p * RESERVOIR_L, 2), "variation": variation})
    valeurs = [x["prix"] for x in pompes]
    bas, haut = min(valeurs), max(valeurs)
    moins = [x for x in pompes if x["prix"] == bas]
    plus = [x for x in pompes if x["prix"] == haut]
    veille_vals = [veille[x["id"]] for x in pompes if x["id"] in veille]
    tendance = round(bas - min(veille_vals), 3) if veille_vals else 0.0
    sortie = {
        "maj": maintenant.strftime("%d/%m/%Y %H:%M"),
        "date": maintenant.strftime("%Y-%m-%d"),
        "carburant": CARBURANT,
        "source": "carbu.com",
        "reservoir_l": RESERVOIR_L,
        "nb_pompes": len(pompes),
        "min_prix": bas, "min_nom": moins[0]["nom"], "min_adresse": adresse_courte(moins[0]["adresse"]), "min_nb": len(moins),
        "max_prix": haut, "max_nom": plus[0]["nom"], "max_adresse": adresse_courte(plus[0]["adresse"]), "max_nb": len(plus),
        "moyenne": round(sum(valeurs) / len(valeurs), 3),
        "ecart_litre": round(haut - bas, 3),
        "tendance_min": tendance,
        "tendance_texte": "en hausse" if tendance > 0 else "en baisse" if tendance < 0 else "stable",
    }
    for pct in (100, 75, 50, 25):
        litres = RESERVOIR_L * pct / 100
        sortie[f"plein_{pct}_litres"] = litres
        sortie[f"plein_{pct}_bas"] = round(litres * bas, 2)
        sortie[f"plein_{pct}_haut"] = round(litres * haut, 2)
        sortie[f"plein_{pct}_gain"] = round(litres * (haut - bas), 2)
    # Textes prets a afficher dans bOS (un champ = une ligne de la page)
    def eur(v, dec=2):
        return f"{v:.{dec}f}".replace(".", ",")

    def avec_autres(liste):
        n = len(liste) - 1
        return liste[0]["nom"] + (f" (+ {n} autre{'s' if n > 1 else ''})" if n else "")

    sortie["txt_min"] = eur(bas, 3) + " €/L"
    sortie["txt_max"] = eur(haut, 3) + " €/L"
    sortie["txt_moyenne"] = eur(sortie["moyenne"], 3) + " €/L"
    sortie["txt_ecart"] = eur(haut - bas, 3) + " €/L"
    sortie["txt_min_nom"] = avec_autres(moins)
    sortie["txt_max_nom"] = avec_autres(plus)
    if not veille_vals:
        sortie["txt_tendance"] = "premier relevé"
    elif tendance == 0:
        sortie["txt_tendance"] = "= stable " + depuis(date_veille, maintenant)
    else:
        signe = "▲ +" if tendance > 0 else "▼ −"
        sortie["txt_tendance"] = signe + eur(abs(tendance), 3) + " €/L " + depuis(date_veille, maintenant)
    for pct in (100, 75, 50, 25):
        sortie[f"txt_plein_{pct}"] = (eur(sortie[f"plein_{pct}_bas"]) + " € à " + eur(sortie[f"plein_{pct}_haut"])
                                      + " € · gain " + eur(sortie[f"plein_{pct}_gain"]) + " €")
    classement = sorted(pompes, key=lambda x: x["prix"])
    for rang, x in enumerate(classement, 1):
        repere = "▼ " if x["prix"] == bas else "▲ " if x["prix"] == haut else ""
        sortie[f"l{rang:02d}"] = (repere + eur(x["prix"], 3) + " € · " + COURT.get(x["id"], x["nom"])
                                  + " · " + adresse_courte(x["adresse"]))
    for rang in range(len(classement) + 1, len(POMPES) + 1):
        sortie[f"l{rang:02d}"] = "-"  # pompe absente du releve du jour
    sortie["top"] = classement[:5]
    sortie["pompes"] = pompes
    return sortie


def main():
    racine = Path(__file__).parent
    f_prix, f_hist = racine / "prix_troc.json", racine / "historique_troc.json"
    maintenant = datetime.now(ZoneInfo("Europe/Brussels"))
    ancien = json.loads(f_prix.read_text("utf-8")) if f_prix.exists() else {}
    hist = json.loads(f_hist.read_text("utf-8")) if f_hist.exists() else []

    prix = lire_prix()
    suivies = {i for i, *_ in POMPES}
    trouves = {k: v for k, v in prix.items() if k in suivies}
    if len(trouves) < 10:
        print(f"Trop peu de prix lus ({len(trouves)}) : fichiers inchanges.", file=sys.stderr)
        return 1

    # Prix de la veille : ceux du fichier actuel s'il date d'un autre jour, sinon ceux qu'il avait gardes.
    if ancien.get("date") and ancien["date"] != maintenant.strftime("%Y-%m-%d"):
        veille = {x["id"]: x["prix"] for x in ancien.get("pompes", [])}
        date_veille = ancien["date"]
    else:
        veille = ancien.get("veille", {})
        date_veille = ancien.get("veille_date")
        if veille and not date_veille:  # fichiers ecrits avant l'ajout de veille_date
            hist_dates = sorted(h["date"] for h in hist if h["date"] != maintenant.strftime("%Y-%m-%d"))
            date_veille = hist_dates[-1] if hist_dates else None
    sortie = construire(trouves, veille, maintenant, date_veille)
    sortie["veille"] = veille
    sortie["veille_date"] = date_veille
    f_prix.write_text(json.dumps(sortie, ensure_ascii=False, indent=1) + "\n", "utf-8")

    hist = [h for h in hist if h["date"] != sortie["date"]]
    hist.append({"date": sortie["date"], "min": sortie["min_prix"], "max": sortie["max_prix"],
                 "moyenne": sortie["moyenne"], "gain_plein": sortie["plein_100_gain"]})
    f_hist.write_text(json.dumps(hist[-400:], ensure_ascii=False, indent=1) + "\n", "utf-8")
    # data_troc.json : detail par pompe et par jour
    f_data = racine / "data_troc.json"
    data = json.loads(f_data.read_text("utf-8")) if f_data.exists() else {"history": []}
    data = {
        "vehicle": {"name": VEHICULE, "tank_l": RESERVOIR_L},
        "fuel": CARBURANT,
        "source": "carbu.com",
        "stations": [{"id": i, "zone": z, "name": n, "addr": a} for i, z, n, a in POMPES],
        "history": [h for h in data.get("history", []) if h["date"] != sortie["date"]],
    }
    data["history"].append({"date": sortie["date"], "time": maintenant.strftime("%H:%M"),
                            "prices": {x["id"]: x["prix"] for x in sortie["pompes"]}})
    data["history"] = data["history"][-400:]
    f_data.write_text(json.dumps(data, ensure_ascii=False, indent=1) + "\n", "utf-8")

    print(f"{sortie['nb_pompes']} pompes, min {sortie['min_prix']} ({sortie['min_nom']}), max {sortie['max_prix']}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
