"""Télécharge la météo 2026 heure par heure (Open-Meteo) pour caler le modèle solaire : météo du jour même et
prévision faite la veille / l'avant-veille, pour plusieurs modèles. Météo seulement, aucune donnée de la maison.
Usage : python meteo_archive.py <sortie.json> [fin AAAA-MM-JJ]"""
import json, sys, time, urllib.request, datetime as dt
LAT, LON = 50.69, 5.25
fin = sys.argv[2] if len(sys.argv) > 2 else (dt.date.today() - dt.timedelta(days=1)).isoformat()
def get(url):
    for i in range(3):
        try:
            with urllib.request.urlopen(url, timeout=120) as r: return json.load(r)
        except Exception as e:
            c = getattr(e, 'read', lambda: b'')()[:200]; print('essai', i, type(e).__name__, e, c); time.sleep(6)
    return None
V = ['shortwave_radiation', 'direct_normal_irradiance', 'diffuse_radiation', 'temperature_2m', 'cloud_cover', 'snow_depth']
base = f"latitude={LAT}&longitude={LON}&start_date=2026-01-01&end_date={fin}&timezone=UTC"
S = {}
def put(nom, W):
    if not W or 'hourly' not in W: print('RIEN', nom); return
    h = W['hourly']; S.setdefault('time', h['time'])
    for k, v in h.items():
        if k == 'time': continue
        n = sum(x is not None for x in v)
        if n > 200: S[nom + '|' + k] = v
        print(nom, k, n)
put('archive', get("https://archive-api.open-meteo.com/v1/archive?" + base + "&hourly=" + ','.join(V)))
for m in ('best_match', 'icon_d2', 'icon_eu', 'meteofrance_arome_france_hd', 'meteofrance_arpege_europe', 'knmi_harmonie_arome_europe', 'dmi_harmonie_arome_europe', 'ecmwf_ifs025', 'gfs_seamless', 'ukmo_seamless'):
    put('jour|' + m, get("https://historical-forecast-api.open-meteo.com/v1/forecast?" + base + "&models=" + m + "&hourly=" + ','.join(V[:5]))); time.sleep(1)
    P = [f"{v}_previous_day{j}" for j in (1, 2) for v in ('shortwave_radiation', 'direct_normal_irradiance', 'diffuse_radiation', 'temperature_2m')]
    put('veille|' + m, get("https://previous-runs-api.open-meteo.com/v1/forecast?" + base + "&models=" + m + "&hourly=" + ','.join(P))); time.sleep(1)
json.dump(S, open(sys.argv[1], 'w'), separators=(',', ':')); print(len(S), 'séries')

# hivers depuis 2022 : température et soleil par jour, pour comparer les consommations de chauffage à météo égale
if len(sys.argv) > 1:
    d = get(f"https://archive-api.open-meteo.com/v1/archive?latitude={LAT}&longitude={LON}&start_date=2022-01-01&end_date={fin}&timezone=Europe%2FBrussels&daily=temperature_2m_mean,shortwave_radiation_sum,wind_speed_10m_mean")
    if d and 'daily' in d: json.dump(d['daily'], open(sys.argv[1].replace('.json', '-hivers.json'), 'w'), separators=(',', ':')); print('hivers', len(d['daily']['time']))
