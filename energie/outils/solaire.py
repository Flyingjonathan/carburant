"""Modèle solaire de la maison (31/12/2026) : le même calcul que energie/lib/solaire.js.
Entrées Open-Meteo par heure (horodatage = FIN de l'heure, UTC) : rayonnement global G, direct normal B, diffus D (W/m²), température T (°C).
Sortie : g = rayonnement utile (W/m², ombre, orientation et échauffement compris) ; puissance = min(gain·g/1000, onduleur).
Paramètres ajustés sur la production réelle : voir calage.py et donnees/calage.json (modele.toit)."""
import numpy as np, datetime as dt
LAT, LON = 50.69, 5.25
MODELES = ['icon_d2', 'icon_eu', 'ecmwf_ifs025', 'ukmo_seamless', 'dmi_harmonie_arome_europe']
VARS = ['shortwave_radiation', 'direct_normal_irradiance', 'diffuse_radiation', 'temperature_2m']
AZN = [-80, -65, -50, -40, -30, -20, -10, 0, 10, 20, 30, 40, 50, 60, 75, 90, 120]   # azimuts de l'horizon (0 = sud, + = ouest)
PAS = [1 / 12, 3 / 12, 5 / 12, 7 / 12, 9 / 12, 11 / 12]
def soleil(ts):
    """ts : secondes UNIX (tableau) -> élévation et azimut en radians (0 = sud, + = ouest)."""
    j = (np.asarray(ts, float) / 86400.0); an = 365.25
    d = (j - 20453.0) % an                              # 20453 = 31/12/2025, donc 1er janvier 2026 = 1
    h = (j % 1.0) * 1440.0; g = 2 * np.pi * (d - 1 ) / 365.0
    eq = 229.18 * (0.000075 + 0.001868 * np.cos(g) - 0.032077 * np.sin(g) - 0.014615 * np.cos(2 * g) - 0.040849 * np.sin(2 * g))
    de = 0.006918 - 0.399912 * np.cos(g) + 0.070257 * np.sin(g) - 0.006758 * np.cos(2 * g) + 0.000907 * np.sin(2 * g) - 0.002697 * np.cos(3 * g) + 0.00148 * np.sin(3 * g)
    H = np.radians((h + eq + 4 * LON) / 4 - 180); la = np.radians(LAT)
    el = np.arcsin(np.sin(la) * np.sin(de) + np.cos(la) * np.cos(de) * np.cos(H))
    az = np.arctan2(np.sin(H) * np.cos(de), np.sin(la) * np.cos(de) * np.cos(H) - np.cos(la) * np.sin(de))
    return el, az
def utile(p, fin, G, B, D, T, S=None):
    """fin : secondes UNIX de fin d'heure. p : dict inclinaison, orientation (azimut), diffus, largeur, reste, echauffement, horizon."""
    b = np.radians(p['inclinaison']); a = np.radians(p['azimut']); bm = 0; mu = 0
    S = S or [soleil(np.asarray(fin, float) - 3600 * (1 - f)) for f in PAS]
    for e, z in S:
        c = np.maximum(0, np.sin(e) * np.cos(b) + np.cos(e) * np.sin(b) * np.cos(z - a)) * (e > 0)
        h = np.interp(np.degrees(z), AZN, p['horizon'])
        t = 1 / (1 + np.exp(-np.clip((np.degrees(e) - h) / p['largeur'], -30, 30)))
        bm = bm + c * (p['reste'] + (1 - p['reste']) * t); mu = mu + np.maximum(0, np.sin(e))
    bm = bm / len(S); mu = np.maximum(mu / len(S), .12); A = np.clip(B / 1250, 0, 1)
    x = bm * (B + D * A / mu) + p['diffus'] * (D * (1 - A) * (1 + np.cos(b)) / 2 + .2 * G * (1 - np.cos(b)) / 2)
    return np.maximum(0, x * (1 - .004 * (T + p['echauffement'] * x - 25)))
def puissance(p, g, echelle=1.0, onduleur=None):
    return np.minimum(p['gain'] * echelle * g / 1000, onduleur or p['onduleur'])
