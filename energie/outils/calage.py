"""Calage du modèle solaire sur la production RÉELLE de la maison (refait le 31/12/2026).
1. production heure par heure : donnees/historique-2026.json, puis la suite relevée par suivi.py (branche « donnees ») ;
2. météo archivée d'Open-Meteo, 5 modèles : celle du jour même et celle prévue la veille ;
3. ajustement : pente, orientation, gain, échauffement, part du ciel diffus et ombre (hauteur d'horizon par direction) ;
4. contrôle : erreur d'une prévision faite LA VEILLE, sur des semaines qui n'ont pas servi à l'ajustement (5 groupes).
Relancé seul le 1er de chaque mois : le résultat n'est gardé que s'il fait au moins aussi bien que le précédent sur les 60 derniers jours.
Sortie : donnees/calage.json (aucune donnée de consommation). Usage : python calage.py [suivi.json] [--force]"""
import json, os, sys, time, urllib.request, datetime as dt, numpy as np
from zoneinfo import ZoneInfo
from scipy.optimize import least_squares
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import solaire as S
np.seterr(all='ignore'); R = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TZ, UTC = ZoneInfo('Europe/Brussels'), dt.timezone.utc; CJ = os.path.join(R, 'donnees', 'calage.json')
args = [a for a in sys.argv[1:] if not a.startswith('--')]
KWC, KWC_NEUF = 4.9, 10.185; ECH = KWC_NEUF / KWC * 1.05          # panneaux neufs : +5 % par rapport aux anciens (vieillissement)
# ---------- production
H = json.load(open(os.path.join(R, 'donnees', 'historique-2026.json'))); Y0 = dt.datetime(2026, 1, 1); prod = {}
fin0 = dt.datetime.fromisoformat(H['fin_mesures']); T0 = Y0.replace(tzinfo=TZ).astimezone(UTC); heure = lambda i: (T0 + dt.timedelta(hours=i)).astimezone(TZ)
for i, v in enumerate(H['pv']):                                   # rang = heures ÉCOULÉES depuis le 1er janvier : l'heure d'été décale l'heure affichée
    d = heure(i)
    if v is not None and d.replace(tzinfo=None) <= fin0: prod[d.strftime('%Y-%m-%dT%H:00')] = v
for a, b in H.get('exclus', []):                                  # journées reconstituées après une coupure du serveur
    for k in [k for k in prod if a <= k[:10] <= b]: del prod[k]
if args and os.path.exists(args[0]):
    for k, e in json.load(open(args[0]))['heures'].items():
        if k > H['fin_mesures'] and e.get('r') is not None: prod[k] = e['r']
j1 = max(prod)[:10]; j0 = max('2026-01-01', (dt.date.fromisoformat(j1) - dt.timedelta(days=800)).isoformat())
# ---------- météo
def get(url):
    for i in range(5):
        try:
            with urllib.request.urlopen(url, timeout=300) as r: return json.load(r)
        except Exception as e: print('essai', i, type(e).__name__, e, getattr(e, 'read', lambda: b'')()[:200]); time.sleep(15)
    raise SystemExit('météo indisponible')
base = f"latitude={S.LAT}&longitude={S.LON}&start_date={j0}&end_date={j1}&timezone=UTC&timeformat=unixtime"
def lire(hote, suf):
    som, nb, fin = None, None, None
    for m in S.MODELES:
        h = get(f"https://{hote}.open-meteo.com/v1/forecast?{base}&models={m}&hourly=" + ','.join(v + suf for v in S.VARS))['hourly']; fin = np.array(h['time'], float)
        a = np.array([[np.nan if x is None else x for x in h[v + suf]] for v in S.VARS], float); ok = ~np.isnan(a.sum(0))
        som = np.zeros_like(a) if som is None else som; nb = np.zeros(a.shape[1]) if nb is None else nb
        som[:, ok] += a[:, ok]; nb[ok] += 1; print(hote, m, int(ok.sum()), 'heures')
    return fin, np.where(nb > 0, som / np.maximum(nb, 1), np.nan)
fin, WJ = lire('historical-forecast-api', ''); f2, WV = lire('previous-runs-api', '_previous_day1'); assert len(fin) == len(f2) and fin[0] == f2[0]
WM = np.where(np.isnan(WV), WJ, (WJ + WV) / 2); n = len(fin)
loc = [dt.datetime.fromtimestamp(t - 3600, UTC).astimezone(TZ) for t in fin]; y = np.array([prod.get(d.strftime('%Y-%m-%dT%H:00'), np.nan) for d in loc])
jour = np.array([d.strftime('%Y-%m-%d') for d in loc]); mois = np.array([d.month for d in loc]); uj, ji = np.unique(jour, return_inverse=True); nd = len(uj)
SOL = [S.soleil(fin - 3600 * (1 - f)) for f in S.PAS]; NH = len(S.AZN)
def params(q): return dict(inclinaison=q[0], azimut=q[1], gain=q[2], echauffement=q[3], diffus=q[4], largeur=q[5], reste=q[6], horizon=list(q[7:]), onduleur=4.6)
def prevoir(p, W, **k): return S.puissance(p, S.utile(p, fin, *np.nan_to_num(W), S=SOL), **k)
Q0 = np.r_[35, 60, 4.5, .05, 1., 2, .3, np.full(NH, 6.)]; LB = np.r_[15, 20, 3, .01, .5, .7, 0, np.full(NH, -2.)]; UB = np.r_[55, 90, 7.5, .16, 1.8, 6, .7, np.full(NH, 30.)]
bon = ~np.isnan(y) & ~np.isnan(WM.sum(0))
def ajuster(sel):
    o = sel & bon; yy = np.where(o, y, 0); env = np.full(13, 10.)
    for m in range(1, 13):
        s = np.bincount(ji[o & (mois == m)], yy[o & (mois == m)], nd); s = s[s > 0]
        if len(s): env[m] = max(4, s.mean())
    wh = 1 / np.sqrt(env[mois]); wd = np.array([1 / np.sqrt(env[int(d[5:7])]) for d in uj])
    def f(q):
        e = np.where(o, prevoir(params(q), WM), 0) - yy; return np.r_[(e * wh)[o], .35 * np.bincount(ji, e, nd) * wd, .15 * np.diff(q[7:], 2) / 4]
    return params(least_squares(f, Q0, bounds=(LB, UB), x_scale=np.r_[10, 20, 1, .03, .3, 2, .2, np.full(NH, 8.)], diff_step=1e-2, max_nfev=60).x)
sem = np.array([(dt.date.fromisoformat(d) - dt.date(2026, 1, 1)).days // 7 for d in jour]) % 5; pv = np.full(n, np.nan)
for g in range(5): pv[sem == g] = prevoir(ajuster(sem != g), WV)[sem == g]
okv = bon & ~np.isnan(WV.sum(0)); a = np.bincount(ji[okv], pv[okv], nd); b = np.bincount(ji[okv], y[okv], nd); c = np.bincount(ji[okv], minlength=nd) >= 23
def wape(s): return round(float(np.abs(a - b)[s].sum() / b[s].sum()), 3)
um = np.array([int(d[5:7]) for d in uj]); hiv = np.isin(um, [11, 12, 1, 2]); rel = np.sort((np.abs(a - b) / np.maximum(b, .01))[c & (b > 1)])
r2 = 1 - np.sum((pv - y)[okv] ** 2) / np.sum((y[okv] - y[okv].mean()) ** 2); P = ajuster(np.ones(n, bool))
err = {'energie': wape(c), 'hiver': wape(c & hiv), 'ete': wape(c & ~hiv), 'median': round(float(rel[len(rel) // 2]), 3), 'p80': round(float(rel[int(len(rel) * .8)]), 3), 'jours': int(c.sum())}
print('erreur prévision de la veille', err, 'R2', round(float(r2), 3))
# ---------- le nouveau calage doit faire au moins aussi bien que l'ancien sur les 60 derniers jours
old = json.load(open(CJ)); po = old.get('modele', {}).get('toit') if isinstance(old.get('modele'), dict) else None
if po and '--force' not in sys.argv:
    rec = okv & (jour > (dt.date.fromisoformat(j1) - dt.timedelta(days=60)).isoformat()); e = lambda p: np.abs(np.bincount(ji[rec], (prevoir(p, WV) - y)[rec], nd)).sum()
    en, eo = e(P), e(po); print('60 derniers jours : nouveau', round(en, 1), 'kWh d\'écart, ancien', round(eo, 1))
    if en > eo * 1.02: print('ancien calage conservé'); raise SystemExit(0)
P = {k: (([round(float(x), 2) for x in v]) if isinstance(v, list) else round(float(v), 4)) for k, v in P.items()}
def parmois(x, a1='2026'):
    o = np.zeros(12); s = np.array([d[:4] == a1 for d in jour]) & ~np.isnan(x); np.add.at(o, mois[s] - 1, x[s]); return [round(float(v), 1) for v in o]
hm = [0.0] * 12
for i, v in enumerate(H['pv']):
    if v is not None: hm[heure(i).month - 1] += v
k0 = np.where(jour == max('2026-01-01', (dt.date.fromisoformat(j1) - dt.timedelta(days=30)).isoformat()))[0][0]
gv = S.utile(P, fin, *np.where(np.isnan(WV), WJ, WV), S=SOL)
out = {'genere': dt.datetime.now(UTC).strftime('%Y-%m-%dT%H:%MZ'), 'source': 'Open-Meteo : moyenne de ' + ', '.join(S.MODELES),
       'mesures': [min(prod), max(prod)],
       'modele': dict({'toit': P, 'r2': round(float(r2), 4), 'kwc_actuel': KWC, 'ac_actuel': 4.6, 'echelle_neuf': round(ECH, 4), 'kwc_neuf': KWC_NEUF},
                      **{k: old['modele'][k] for k in ('kc', 'decalage_h', 'gamma', 'kt', 'facteur_mois') if k in old['modele']}),   # ancien calcul : seulement pour une page encore en cache
       'ecart_journalier': err, 'mois_mesure': [round(x, 1) for x in hm],
       'mois_modele': {'actuelle': parmois(prevoir(P, WJ)), 'panneaux_sma': parmois(prevoir(P, WJ, echelle=ECH, onduleur=4.6)), 'deye_2030': parmois(prevoir(P, WJ, echelle=ECH, onduleur=10.0))},
       'recent': {'debut': loc[k0].strftime('%Y-%m-%dT%H:00'), 'veille': True, 'g': [None if np.isnan(x) else round(float(x), 1) for x in gv[k0:]], 't': [None] * (n - k0)}}
json.dump(out, open(CJ, 'w'), ensure_ascii=False, separators=(',', ':'))
print(json.dumps({k: v for k, v in out.items() if k != 'recent'}, ensure_ascii=False, indent=1))
