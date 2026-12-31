"""Toutes les 30 minutes (GitHub Actions) :
 1. prévision solaire de la maison (5 modèles météo + solaire.py, calage.json), en kWh par heure, gardée « de la veille » (p1) et « du jour même » (p0) ;
    l'ancienne irradiation 35°/200° (g0, g1, ga) reste relevée comme secours ;
 2. production PV du jour lue sur le serveur MQTT (message retenu maison/energie/etat, compteur pvj),
    répartie heure par heure.
Uniquement de la production : aucune donnée de consommation n'est écrite ici.
Usage : python suivi.py <dossier de la branche donnees>"""
import json, os, sys, ssl, time, urllib.request, datetime as dt
from zoneinfo import ZoneInfo
TZ = ZoneInfo('Europe/Brussels'); LAT, LON, TILT, AZ = 50.69, 5.25, 35, 20
ICI = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, ICI)
OUT = os.path.join(sys.argv[1] if len(sys.argv) > 1 else 'd', 'energie'); os.makedirs(OUT, exist_ok=True)
now_utc = dt.datetime.now(dt.timezone.utc); now_loc = now_utc.astimezone(TZ)
def load(name, default):
    try: return json.load(open(os.path.join(OUT, name)))
    except Exception: return default
def save(name, obj): json.dump(obj, open(os.path.join(OUT, name), 'w'), ensure_ascii=False, separators=(',', ':'))
def loc2utc(s): return dt.datetime.fromisoformat(s).replace(tzinfo=TZ).astimezone(dt.timezone.utc)
# ---------- 1. prévision
url = (f"https://api.open-meteo.com/v1/forecast?latitude={LAT}&longitude={LON}"
       f"&hourly=global_tilted_irradiance,temperature_2m,cloud_cover&tilt={TILT}&azimuth={AZ}"
       f"&timezone=Europe%2FBrussels&past_days=2&forecast_days=4")
P = None; GU = {}
try:
    import numpy as np, solaire as SO
    TOIT = json.load(open(os.path.join(ICI, '..', 'donnees', 'calage.json')))['modele']['toit']
    u = (f"https://api.open-meteo.com/v1/forecast?latitude={SO.LAT}&longitude={SO.LON}&timeformat=unixtime&timezone=UTC&past_days=2&forecast_days=4"
         f"&models={','.join(SO.MODELES)}&hourly={','.join(SO.VARS)}")
    with urllib.request.urlopen(u, timeout=90) as r: m = json.load(r)['hourly']
    W = [np.nanmean(np.array([m[f'{v}_{k}'] for k in SO.MODELES if f'{v}_{k}' in m], float), 0) for v in SO.VARS]
    for t, g in zip(m['time'], SO.utile(TOIT, np.array(m['time'], float), *W)):
        if g == g: GU[dt.datetime.fromtimestamp(t - 3600, dt.timezone.utc).astimezone(TZ).strftime('%Y-%m-%dT%H:00')] = round(float(g), 1)
    print('modèle maison :', len(GU), 'heures')
except Exception as e: print('modèle maison absent :', type(e).__name__, e)
for i in range(3):
    try:
        with urllib.request.urlopen(url, timeout=60) as r: P = json.load(r); break
    except Exception as e: print('prévision, essai', i, e); time.sleep(8)
S = load('suivi.json', {'heures': {}, 'releves': []})
H = S['heures']
if P:
    h = P['hourly']
    # clé = heure de DÉBUT (l'horodatage Open-Meteo marque la fin de l'heure moyennée)
    starts = [(dt.datetime.fromisoformat(t) - dt.timedelta(hours=1)).strftime('%Y-%m-%dT%H:00') for t in h['time']]
    save('prevision.json', {'genere': now_utc.strftime('%Y-%m-%dT%H:%MZ'), 'debut_heure': starts,
                            'g': h['global_tilted_irradiance'], 't': h['temperature_2m'], 'nuages': h.get('cloud_cover'), 'gu': [GU.get(k) for k in starts] if GU else None})
    for k, g, t in zip(starts, h['global_tilted_irradiance'], h['temperature_2m']):
        if g is None: continue
        e = H.setdefault(k, {}); start = loc2utc(k)
        e['ga'] = round(g, 1)                     # dernière valeur connue (pour les heures passées : quasi mesurée)
        if k in GU: e['pa'] = round(float(SO.puissance(TOIT, GU[k])), 3)
        if start > now_utc:                       # prévision faite avant le début de l'heure
            if k in GU:
                e['p0'] = e['pa']
                if now_loc.date() < start.astimezone(TZ).date(): e['p1'] = e['pa']
            e['g0'] = round(g, 1); e['t0'] = round(t, 1) if t is not None else None
            if now_loc.date() < start.astimezone(TZ).date():   # faite un jour précédent
                e['g1'] = round(g, 1); e['t1'] = e['t0']
# ---------- 2. production réelle (MQTT)
host, user, pw = (os.environ.get(k, '').strip() for k in ('EMQX_HOTE', 'EMQX_UTILISATEUR', 'EMQX_MOT_DE_PASSE'))
pvj = None
if host and user and pw:
    try:
        import paho.mqtt.client as mqtt
        got = {}
        def on_msg(c, u, m): got['p'] = m.payload.decode('utf-8', 'replace')
        c = mqtt.Client(mqtt.CallbackAPIVersion.VERSION2, client_id='suivi-gh-' + str(int(time.time())))
        c.username_pw_set(user, pw); c.tls_set(cert_reqs=ssl.CERT_REQUIRED)
        c.on_message = on_msg
        c.on_connect = lambda c, u, f, rc, p=None: c.subscribe('maison/energie/etat', qos=0)
        c.connect(host.replace('mqtts://', '').split(':')[0], 8883, keepalive=30); c.loop_start()
        for _ in range(40):
            if 'p' in got: break
            time.sleep(0.5)
        c.loop_stop(); c.disconnect()
        if 'p' in got:
            kv = dict(x.split('=', 1) for x in got['p'].split(';') if '=' in x)
            pvj = float(kv['pvj'].replace(',', '.'))
            print('pvj lu :', pvj)
        else: print('pas de message retenu reçu')
    except Exception as e: print('MQTT :', type(e).__name__, e)
else: print('secrets EMQX absents : production réelle non relevée')
R = S['releves']
if pvj is not None: R.append([now_utc.strftime('%Y-%m-%dT%H:%MZ'), now_loc.strftime('%Y-%m-%d'), round(pvj, 3)])
lim = (now_utc - dt.timedelta(days=10)).strftime('%Y-%m-%dT%H:%MZ'); R[:] = [r for r in R if r[0] >= lim]
# répartition heure par heure : écart du compteur entre deux relevés du même jour, au prorata de l'ensoleillement prévu
def weight(k):
    e = H.get(k, {})
    for f in ('pa', 'ga', 'g0', 'g1'):
        if e.get(f) is not None: return e[f]
    return 0.0
from collections import defaultdict
byday = defaultdict(list)
for t, d, v in R: byday[d].append((dt.datetime.fromisoformat(t.replace('Z', '+00:00')), v))
for d, L in byday.items():
    L.sort(); midnight = dt.datetime.fromisoformat(d + 'T00:00').replace(tzinfo=TZ).astimezone(dt.timezone.utc)
    pts = [(midnight, 0.0)] + L
    acc = defaultdict(float); covered_until = pts[-1][0]
    for (ta, va), (tb, vb) in zip(pts, pts[1:]):
        dv = max(0.0, vb - va); span = []
        t = ta
        while t < tb:
            hs = t.astimezone(TZ).replace(minute=0, second=0, microsecond=0)
            he = hs + dt.timedelta(hours=1); seg_end = min(tb, he.astimezone(dt.timezone.utc))
            frac = (seg_end - t).total_seconds() / 3600; k = hs.strftime('%Y-%m-%dT%H:00')
            span.append((k, frac * weight(k), frac)); t = seg_end
        wsum = sum(w for _, w, _ in span); fsum = sum(f for _, _, f in span) or 1
        for k, w, f in span: acc[k] += dv * (w / wsum if wsum > 0 else f / fsum)
    for k, v in acc.items():
        he = loc2utc(k) + dt.timedelta(hours=1)
        if he <= covered_until: H.setdefault(k, {})['r'] = round(v, 3)
    j = S.setdefault('jours', {}); j[d] = round(max(v for _, v in L), 2)
# on garde 400 jours
lim = (now_loc - dt.timedelta(days=400)).strftime('%Y-%m-%dT00:00')
S['heures'] = {k: v for k, v in sorted(H.items()) if k >= lim}
S['maj'] = now_utc.strftime('%Y-%m-%dT%H:%MZ')
save('suivi.json', S)
print('heures suivies :', len(S['heures']), '| relevés :', len(R))
