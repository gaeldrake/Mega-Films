# Résultats du prototype TGDrive

## Constats réels du sandbox de l'agent (avant accès utilisateur)

Mesurés, pas supposés — ils expliquent pourquoi les tests Telegram réels
n'ont **pas** pu être exécutés ici :

| Vérification | Résultat observé |
|---|---|
| Docker / Podman | Absents (`docker: command not found`) — impossible de lancer TGDrive ou MongoDB local |
| MongoDB local (`mongod`/`mongosh`) | Absents |
| ffmpeg système | Absent (un ffmpeg embarqué existe dans l'environnement de test du site, mais pas de Docker pour l'image TGDrive) |
| Telegram depuis le sandbox | `curl https://api.telegram.org` → `000`, `SSL_ERROR_SYSCALL` ; idem `core.telegram.org` — réseau sortant restreint, Telegram injoignable |
| Secrets Telegram / canal de test | Aucun fourni (volontairement hors chat/Git) — aucun envoi réel possible |
| Vidéo à droits détenus | Aucune fournie — aucune vidéo tiers utilisée |
| Source TGDrive lue | Clone `--branch v2.0.0 --depth 1` de `TechShreyash/TGDrive` effectué depuis GitHub ; `compose.yaml`, `docs/setup.md`, `docs/backup-recovery.md`, `docs/new-user-guide.md`, `docs/usage.md` lus (base du `docker-compose.yml` et du protocole du prototype) |
| Site Mega Films / sa base | **Non touchés** : aucun fichier du site modifié, aucune migration, aucune écriture en base |

Conclusion sandbox : prototype **construit et prêt à exécuter** sur une
machine avec Docker + accès Telegram + secrets locaux, mais **aucun des
7 tests réels (envoi → restauration) n'a été exécuté**. Aucun chiffre
inventé ci-dessous : les cases sont à remplir lors de l'exécution réelle.

## Résultats à mesurer (machine utilisateur, secrets dans `.env` local)

Fichier de test : à compléter (`scripts/make-sample-video.sh` ou vidéo à droits détenus)
— taille : ____ octets · durée : ____ s · SHA-256 : ____

| # | Test | Critère | Mesure réelle | Verdict |
|---|---|---|---|---|
| 1 | Envoi | Completed dans l'UI, taille affichée = taille fichier | à mesurer (durée, débit) | ☐ |
| 2 | Lecture | Première image sans erreur | à mesurer (délai 1ʳᵉ image) | ☐ |
| 3 | Avance rapide | 206 à début/milieu/fin, segments identiques (SHA-256) | `probe.py stream` → `results/stream-*.json` | ☐ |
| 4a | Reprise HTTP | Octets repris à l'offset = segment direct | `probe.py stream` (étape resume) | ☐ |
| 4b | Reprise lecteur | Réouvrir → « Continue » reprend la position (même navigateur ; autre navigateur ?) | à observer | ☐ |
| 5 | 5 lectures simultanées | 5/5 en 206, latences notées, pas de FloodWait bloquant | `probe.py stream --concurrent 5` | ☐ |
| 6 | Redémarrage | `restart app` puis stop/up : fichier toujours lisible | à mesurer (temps de retour) | ☐ |
| 7 | Sauvegarde | Archive `.tgdb` confirmée + recovery key exportée hors serveur + `backup-mongo.sh` + SHA-256 | à vérifier (fichiers, pas de secret dans Git) | ☐ |
| 8 | Restauration | Répétition sur destination séparée : catalogue + lecture OK avec la clé seule | à mesurer | ☐ |

Limites rencontrées pendant l'exécution réelle : à remplir (FloodWait,
découpage > 2 Go non testé sauf fichier fourni, reprise multi-navigateurs,
etc.).
