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
