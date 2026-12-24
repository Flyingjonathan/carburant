# Énergie maison en direct

Page `index.html` : le schéma des flux d'énergie de la maison (soleil, réseau, maison, voiture, batterie) en temps réel.

- Les mesures viennent de bOS (ComfortClick), qui publie toutes les 5 s sur le topic `maison/energie/etat` d'un serveur MQTT EMQX Cloud Serverless. Le contenu du message ressemble à ceci : `pv=1234,5;maison=890;ve=0`, en W. « maison » est le compteur House, borne comprise.
- La page s'y abonne par WebSocket sécurisé (port 8084) avec un identifiant **en lecture seule**.
- **Aucun identifiant n'est dans ce dépôt.** On les tape une fois par appareil via « Réglages » : ils restent dans le navigateur de cet appareil. On peut aussi les passer dans le fragment de l'adresse, après le `#`, qui n'est jamais envoyé au serveur : `#h=<cluster>&u=<utilisateur>&p=<mot de passe>&v=tuile`. `v=tuile` donne un affichage sans en-tête, pour une tuile bOS.
- `mqtt.min.js` : bibliothèque MQTT.js 5.18 (licence MIT), embarquée pour ne dépendre d'aucun CDN.

## Batteries virtuelles (17/12/2026)

bOS simule chaque minute 4 batteries Deye virtuelles (5,12 / 10,24 / 16 / 32 kWh) sur les vraies mesures :
`Tasks\Électricité\Énergie en direct\Batteries virtuelles`. Elles se chargent uniquement avec ce qui part au réseau
et n'alimentent que la maison (pas la voiture). Résultats publiés sur `maison/energie/batt_a`, `batt_b` et `bilan`.
La page affiche la batterie choisie sur le schéma (« simulée ») et un tableau : charge, réseau évité aujourd'hui et
depuis le 17/12, autonomie sur un an (repère calculé sur les mesures horaires 2026, panneaux actuels).

## Prévision 72 h (17/12/2026)

`energie/accueil/` : page d'accueil du thème GSM de bOS (tuile web du haut). Maison en 3D isométrique avec le ciel réel de Waremme (soleil, lune et sa phase, nuages, pluie, neige, brouillard selon Open-Meteo), flux animés à partir de `maison/energie/etat` (même identifiants en lecture seule que la page en direct, gardés sur l'appareil), production du jour et prévision du jour / du lendemain avec le modèle de `donnees/calage.json`. Adresse dans bOS : `…/energie/accueil/?v=1#v=tuile&h=<serveur>&u=page-lecture`. Démo : `#demo&t=2026-06-20T13:00&pv=4.1&house=1.3&code=1&cloud=10`.

`energie/accueil/ciel.html` et `energie/accueil/maison.html` : page 2 de l'accueil GSM. Ciel : météo du moment (icône animée), courbe du jour (prévision solaire du toit, production réelle par heure depuis `suivi.json`, température), 5 jours avec kWh prévus. Maison : 6 cartes animées lues sur `maison/energie/confort` et `confort2` (messages bOS E7a/E7b, jamais sur GitHub) : salon/étage/humidité, dehors, citerne, chauffage et brûleur, lumières, présence et volets. Démo : `maison.html#demo`.

`energie/prevision/` : prévision solaire sur 72 h pour le toit (35°, orienté 200°), calculée avec la météo Open-Meteo et un modèle
calé sur la production 2026 (`energie/donnees/calage.json`, workflow « Énergie - calage du modèle solaire »). Onglets : 72 heures
(installation actuelle, panneaux neufs, objectif 2030 ; batteries simulées ; quand charger la voiture), bilan 2026, prévu / réel.
Le workflow « Énergie - suivi prévision et production » relève toutes les 30 minutes la prévision et la production du jour sur la
branche `donnees`. Uniquement de la production solaire : la consommation n'est jamais publiée ici, elle arrive par MQTT.

22/12/2026 - accueil/maison.html : clé `v` du message chauffage = exception datée (`AAAA-MM-JJ/AAAA-MM-JJ HH:MM-HH:MM`), prioritaire sur `p`. Si l'état réel (`hc`) contredit le planning reçu, la tuile n'annonce plus de prochain changement.

24/12/2026 - `energie/mur/` : accueil de l'écran mural (iiyama 15,6", processeur modeste). Une seule page remplace les 4 tuiles du thème GSM : maison, production solaire, température, 5 jours, cartes. Aucune animation ; dernières valeurs gardées sur l'appareil et affichées tout de suite ; `sw.js` met la page en cache. Essai : `#demo&chrono` (valeurs fictives, temps de chargement affiché).

24/12/2026 - Écran mural : `accueil/*.html` et `vues/` passent en mode `lent` sur un Android à 4 coeurs ou moins (forçable avec `&lent`) : même dessin, sans animations d'arrivée, flux à cadence réduite, MQTT chargé après le premier affichage, dernières valeurs gardées sur l'appareil. Les téléphones gardent toutes les animations. Vue `sante` en tuile basse : les cartes en alerte passent devant.
