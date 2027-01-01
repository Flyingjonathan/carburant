"""Mise à jour automatique des pages affichées dans bOS (19/12/2026).
Chaque page contient la constante MAJ_VERSION et vérifie dès l'ouverture, puis toutes les 3 min (et au retour sur l'écran) le fichier energie/version.txt.
Si la version en ligne est plus récente, la page se recharge d'elle-même avec ?maj=<version> (adresse nouvelle = pas de cache).
Usage : python3 energie/outils/maj_version.py  -> nouvelle version partout (à lancer à chaque modification de page)."""
import re,datetime,pathlib,zoneinfo
R=pathlib.Path(__file__).resolve().parents[1]
PAGES=['accueil/index.html','accueil/ciel.html','accueil/maison.html','accueil/temp.html','accueil/dehors.html','accueil/eclairage.html','accueil/meteo.html','vues/index.html','ecran/index.html','agenda/index.html','dejeuner/index.html']
V=datetime.datetime.now(zoneinfo.ZoneInfo('Europe/Brussels')).strftime('%Y%m%d%H%M') # heure belge, quel que soit le poste
AV=(R/'version.txt').read_text().strip()
if AV.isdigit() and int(V)<=int(AV): V=str(int(AV)+1) # toujours plus grand que la version précédente, sinon les écrans ne se rechargent pas
SNIP='''<script>/* mise à jour automatique : recharge la page quand une nouvelle version est en ligne (voir energie/outils/maj_version.py) */
(()=>{const MAJ_VERSION='__V__';const chk=lent=>fetch(new URL('../version.txt',location.href).href+'?'+Date.now(),{cache:'no-store'}).then(r=>r.ok?r.text():'').then(t=>{t=(t||'').trim();
 if(!/^\\d{12}$/.test(t)||t<=MAJ_VERSION)return;const u=new URL(location.href);if(u.searchParams.get('maj')===t){if(lent!==1)return;u.searchParams.set('k',Date.now());}u.searchParams.set('maj',t);location.replace(u.href);}).catch(()=>{});
 setTimeout(chk,200);setTimeout(chk,15000);setInterval(chk,3*60000,1);document.addEventListener('visibilitychange',()=>{if(!document.hidden)chk();});})();</script>'''
for p in PAGES:
    f=R/p;s=f.read_text(encoding='utf-8')
    if "MAJ_VERSION='" in s: s=re.sub(r"MAJ_VERSION='\d+'",f"MAJ_VERSION='{V}'",s)
    else: s=s.replace('</body>',SNIP.replace('__V__',V)+'\n</body>',1); assert 'MAJ_VERSION' in s,p
    f.write_text(s,encoding='utf-8')
(R/'version.txt').write_text(V+'\n')
print('version',V)
