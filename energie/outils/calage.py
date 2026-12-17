"""Calage du modèle de production sur les mesures 2026 (bOS) et la météo archivée d'Open-Meteo.
Toit : inclinaison 35°, orientation 200° (sud-sud-ouest) = azimut Open-Meteo +20°.
Sortie : energie/donnees/calage.json (aucune donnée de consommation)."""
import json, urllib.request, urllib.error, datetime as dt, os, time
LAT, LON, TILT, AZ = 50.69, 5.25, 35, 20
AC, KWC, KWC_NEUF = 4.6, 4.9, 10.185
SCALE = KWC_NEUF / KWC * 1.05          # panneaux neufs : +5 % par rapport aux anciens (vieillissement)
GAMMA, KT = -0.004, 0.03               # -0,4 %/°C ; échauffement des cellules ≈ 0,03 °C par W/m²
H = json.load(open('energie/donnees/historique-2026.json'))
pv = H['pv']; Y0 = dt.datetime(2026, 1, 1)
fin = dt.datetime.fromisoformat(H['fin_mesures'])
def get(url):
    for i in range(4):
        try:
            with urllib.request.urlopen(url, timeout=90) as r: return json.load(r)
        except Exception as e:
            print('essai', i, e); time.sleep(10)
    raise RuntimeError(url)
q = (f"latitude={LAT}&longitude={LON}&start_date=2026-01-01&end_date={fin:%Y-%m-%d}"
     f"&hourly=global_tilted_irradiance,temperature_2m&tilt={TILT}&azimuth={AZ}&timezone=Europe%2FBrussels")
src = None
for base, nom in (("https://historical-forecast-api.open-meteo.com/v1/forecast", "prévisions archivées Open-Meteo"),
                  ("https://archive-api.open-meteo.com/v1/archive", "réanalyse Open-Meteo")):
    try:
        W = get(base + "?" + q); src = nom; break
    except Exception as e: print(base, e)
T = W['hourly']['time']; G = W['hourly']['global_tilted_irradiance']; TA = W['hourly']['temperature_2m']
# l'heure Open-Meteo « hh:00 » = moyenne de l'heure qui se termine à hh:00 ; nos mesures : index = heure de début
gi = {}
for t, g, ta in zip(T, G, TA):
    if g is None: continue
    k = int((dt.datetime.fromisoformat(t) - Y0).total_seconds() // 3600)
    gi[k] = (g, ta if ta is not None else 10.0)
last = int((fin - Y0).total_seconds() // 3600)
def x_of(g, ta): return g * (1 + GAMMA * (ta + KT * g - 25)) / 1000.0
best = None
for lag in (-1, 0, 1, 2):
    xs = []; ys = []
    for k in range(last + 1):
        w = gi.get(k + lag)
        if w is None or pv[k] is None: continue
        xs.append(x_of(*w)); ys.append(pv[k])
    kc = sum(a * b for a, b in zip(xs, ys)) / sum(a * a for a in xs)
    for _ in range(3):   # on écarte les heures écrêtées par l'onduleur
        sel = [(a, b) for a, b in zip(xs, ys) if a > 0.01 and kc * a < 0.85 * AC]
        kc = sum(a * b for a, b in sel) / sum(a * a for a, b in sel)
    my = sum(ys) / len(ys)
    ss = sum((b - min(kc * a, AC)) ** 2 for a, b in zip(xs, ys)); st = sum((b - my) ** 2 for b in ys)
    r2 = 1 - ss / st
    print('décalage', lag, 'kc', round(kc, 3), 'R2', round(r2, 4))
    if best is None or r2 > best[2]: best = (lag, kc, r2)
lag, kc, r2 = best
mois_m = [0.0] * 12; mois_r = [0.0] * 12; heure_m = [0.0] * 24; heure_r = [0.0] * 24
jours = {}
for k in range(last + 1):
    w = gi.get(k + lag)
    if w is None or pv[k] is None: continue
    t = Y0 + dt.timedelta(hours=k); m = min(kc * x_of(*w), AC)
    mois_m[t.month - 1] += m; mois_r[t.month - 1] += pv[k]; heure_m[t.hour] += m; heure_r[t.hour] += pv[k]
    d = jours.setdefault(t.strftime('%Y-%m-%d'), [0.0, 0.0]); d[0] += m; d[1] += pv[k]
fm = [round(r / m, 3) if m > 5 else 1.0 for m, r in zip(mois_m, mois_r)]
fh = [round(r / m, 3) if m > 2 else None for m, r in zip(heure_m, heure_r)]
# écart des totaux journaliers une fois corrigés par mois
err = []
for d, (m, r) in jours.items():
    mo = int(d[5:7]) - 1; m2 = m * fm[mo]
    if r > 1.0: err.append(abs(m2 - r) / r)
err.sort()
# production mensuelle 2026 avec la même météo : actuelle, nouveaux panneaux + SMA, objectif 2030 (Deye 10 kW)
an = {'actuelle': [0.0] * 12, 'panneaux_sma': [0.0] * 12, 'deye_2030': [0.0] * 12}
for k in range(last + 1):
    w = gi.get(k + lag)
    if w is None: continue
    t = Y0 + dt.timedelta(hours=k); x = x_of(*w) * fm[t.month - 1]
    an['actuelle'][t.month - 1] += min(kc * x, AC)
    an['panneaux_sma'][t.month - 1] += min(kc * SCALE * x, AC)
    an['deye_2030'][t.month - 1] += min(kc * SCALE * x, 10.0)
# 30 derniers jours de météo archivée (pour comparer prévu / réel dès le premier jour)
k0 = last - 30 * 24
rec = {'debut': (Y0 + dt.timedelta(hours=k0)).strftime('%Y-%m-%dT%H:00'),
       'g': [gi.get(k + lag, (None, None))[0] for k in range(k0, last + 1)],
       't': [gi.get(k + lag, (None, None))[1] for k in range(k0, last + 1)]}
out = {'genere': dt.datetime.utcnow().strftime('%Y-%m-%dT%H:%MZ'), 'source': src,
       'toit': {'lat': LAT, 'lon': LON, 'inclinaison': TILT, 'orientation': 200, 'azimut_openmeteo': AZ},
       'modele': {'kc': round(kc, 4), 'decalage_h': lag, 'gamma': GAMMA, 'kt': KT, 'r2': round(r2, 4),
                  'kwc_actuel': KWC, 'ac_actuel': AC, 'echelle_neuf': round(SCALE, 4), 'kwc_neuf': KWC_NEUF,
                  'facteur_mois': fm, 'facteur_heure': fh},
       'ecart_journalier': {'median': round(err[len(err) // 2], 3), 'p80': round(err[int(len(err) * .8)], 3), 'jours': len(err)},
       'mois_mesure': [round(x, 1) for x in mois_r], 'mois_modele': {k: [round(x, 1) for x in v] for k, v in an.items()},
       'recent': rec}
json.dump(out, open('energie/donnees/calage.json', 'w'), ensure_ascii=False, separators=(',', ':'))
print(json.dumps({k: v for k, v in out.items() if k != 'recent'}, ensure_ascii=False, indent=1))
