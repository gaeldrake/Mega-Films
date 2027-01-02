# Prototype TGDrive — évaluation isolée pour Mega Films

Prototype **entièrement séparé du site Mega Films** : dossier propre, projet
Docker propre (`tgdrive-prototype`), volumes propres (`tgdrive-proto-*`),
port local propre (`127.0.0.1:18000`), MongoDB propre, canal Telegram privé
de test dédié. **Ni le code du site, ni sa base, ni ses clés ne sont touchés
ni réutilisés.** Flask/TypeScript du site restent inchangés ; ce prototype
est autonome et jetable.

## Quel TGDrive, et pourquoi

Il existe plusieurs projets homonymes. Celui retenu est
**TechShreyash/TGDrive v2.0.0** (tag épinglé), car c'est le seul qui coche
« Docker Compose + MongoDB + canal Telegram privé » :

- les fichiers vivent dans un **canal Telegram privé** (découpés si besoin),
  MongoDB ne contient que catalogue, réglages et état des transferts ;
- reprise d'envoi, streaming vidéo avec « Continue à la position sauvegardée
  **dans ce navigateur** », liens de partage révocables, **sauvegardes de
  base chiffrées (`.tgdb`)** avec clé de recovery séparée ;
- MongoDB doit être un **replica set** (transactions) — Atlas ou replica
  set mono-nœud local (fourni ici en profil `localmongo`).

Écartés : `tgdrive/teldrive` (PostgreSQL, compte MTProto personnel) et
`mrmastrodotin/TgDrive` (SQLite/Turso, modèle différent).

## Prérequis (sur votre machine/serveur, pas dans le sandbox de l'agent)

- Docker Engine/Desktop récent + Compose 2.24+ + Buildx (`docker info`,
  `docker compose version`, `docker buildx version` doivent répondre).
- Un accès internet vers Telegram (le conteneur doit joindre Telegram).
- **Un compte Telegram dédié au prototype** (recommandé : jetable, jamais
  votre compte principal — un bot/canal automatisé peut être limité) avec :
  - un bot créé via @BotFather (token) ;
  - une app sur my.telegram.org (**API_ID** / **API_HASH**) ;
  - un **canal broadcast privé** de test (pas de nom public, suppression
    automatique **désactivée**), bot ajouté administrateur avec
    **Post Messages** + **Delete Messages** ;
  - votre **ID Telegram numérique** : envoyez `/start` au bot, puis ouvrez
    `https://api.telegram.org/bot<VOTRE_TOKEN>/getUpdates` et lisez
    `result[].message.from.id` (gardez cette URL privée, elle contient le token).
- **Une vidéo dont vous avez les droits** pour le test d'envoi (ou le script
  `scripts/make-sample-video.sh` qui génère une mire locale de 12 s —
  droits évidents, aucun contenu tiers ; ne pas y mettre de contenu tiers).

> Ne collez **aucun secret** (token, API_HASH, mot de passe) dans un chat,
> un commit ou un rapport partagé. Ils vivent uniquement dans
> `prototype-tgdrive/.env` sur la machine qui exécute le prototype
> (fichier ignoré par Git, `chmod 600`).

## Installation

```bash
cd prototype-tgdrive
git clone --branch v2.0.0 --depth 1 https://github.com/TechShreyash/TGDrive.git TGDrive-src
cp .env.example .env && chmod 600 .env   # puis remplir .env avec les valeurs du prototype
docker compose --profile localmongo config --quiet   # syntaxe seulement ; la sortie complète affiche les secrets, la garder privée
docker compose --profile localmongo up -d --build
docker compose --profile localmongo ps
python3 scripts/probe.py health
```

Ouvrir <http://127.0.0.1:18000>, se connecter avec `ADMIN_PASSWORD`,
**Connections → Refresh** (vérifie le bot), puis
**Storage & Backups → Save recovery key** (voir § suivant — à faire
**avant** tout test important).

Mongo externe (Atlas dédié au prototype uniquement) : renseigner
`MONGODB_URI` dans `.env` ; le service `mongo` local reste optionnel
(profil) et ne sera pas démarré sans le profil.

## Sauvegarder la clé de chiffrement / recovery (point critique)

TGDrive v2 a **trois couches de secrets distinctes**, à sauvegarder
séparément — les confondre est la principale cause de perte définitive :

| Couche | Quoi | Où elle vit |
|---|---|---|
| 1. Identifiants | `API_HASH`, token du bot, `ADMIN_PASSWORD`, URI Mongo | `prototype-tgdrive/.env` (machine du prototype) |
| 2. Clés générées | Clés de session **et** `MONGODB_BACKUP_KEY` générées au premier démarrage (`TGDRIVE_AUTO_SECRETS=true`), sessions de bot | Volume Docker `tgdrive-proto-data` (`/app/data`, sessions incluses) |
| 3. Recovery key exportée | `tgdrive-recovery-key.env` contenant `MONGODB_BACKUP_KEY=` (64 caractères hex) — **la clé qui déchiffre les archives `.tgdb`** | Le fichier téléchargé depuis l'interface — **à sortir du serveur** |

**Comment la sauvegarder (recommandation opérationnelle) :**

1. Après le premier login, **Storage & Backups → Save recovery key**,
   puis après chaque sauvegarde confirmée (« Back up now » → archive
   confirmée), **ré-exporter** : les clés tournent par génération
   (`restore_point` / `next_backup_key`…). Conservez les **anciens
   exports** appariés à leurs anciennes archives ; n'en supprimez aucun
   tant que l'archive correspondante peut servir.
2. Rangez le fichier de recovery key dans **votre gestionnaire de mots de
   passe** (champ fichier/pièce jointe) **et** sur un support hors ligne
   chiffré (disque externe chiffré, coffre), **séparé du serveur et des
   archives** : quiconque possède à la fois une archive `.tgdb` et sa clé
   peut lire le catalogue et les credentials sauvegardés. Jamais dans Git,
   jamais par chat/e-mail, jamais dans le même dossier cloud que les archives.
3. Sauvegardez aussi ce qui la rend utile : le **volume
   `tgdrive-proto-data`** (clés générées + sessions privées des bots,
   à traiter comme des tokens), les **originaux de vos fichiers** hors
   Telegram, et l'accès admin du canal/bot (compte dédié).
4. **Testez la restauration** sur une destination jetable séparée avant de
   compter dessus (répétition de recovery), et revérifiez périodiquement.
5. Deux irréversibilités à connaître : le **mot de passe web ne déchiffre
   pas** les archives (seule la recovery key le fait ; clé perdue =
   archive illisible) ; et **une sauvegarde de base ne recrée pas les
   octets supprimés de Telegram** (message effacé du canal = fichier perdu,
   sauf copie indépendante confirmée ou original conservé).

Le canal de backup indépendant optionnel (2ᵉ compte/canal, copie confirmée
des documents + capsule chiffrée) ajoute un fichier
`tgdrive-channel-recovery-key.json` avec sa propre logique de générations :
mêmes règles de sauvegarde séparée et de conservation des exports.

## Protocole de test (à exécuter sur votre machine)

Remplir `RESULTS.md` au fur et à mesure. Vidéo : fichier à droits détenus,
idéalement 200–800 Mo pour des mesures lisibles (le découpage > 2 Go
constaté dans la doc TGDrive n'est **pas** couvert par ce prototype sauf
fichier ≥ 2 Go fourni).

1. **Envoi** — glisser-déposer dans l'UI, chronométrer jusqu'à **Completed**,
   noter taille/durée/débit, vérifier l'octet-count affiché. Garder l'original.
2. **Lecture** — lire la vidéo dans le lecteur TGDrive ; noter le délai
   jusqu'à la première image ; copier l'URL complète de lecture
   (DevTools → Réseau → requête « stream », ou lien de partage lecture seule).
3. **Avance rapide** — `python3 scripts/probe.py stream --url "<URL>" --cookie nom=valeur`
   : vérifie les réponses 206 aux positions début/milieu/fin, relit le segment
   du milieu deux fois (intégrité SHA-256).
4. **Reprise** — (a) technique : la sonde télécharge 256 Kio, reprend à
   l'offset et compare les octets au segment direct ; (b) lecteur : lire
   ~30 s, fermer l'onglet, rouvrir → « Continue » reprend-il ? (position
   sauvegardée **dans ce navigateur** selon la doc TGDrive : tester aussi
   un autre navigateur, échec attendu).
5. **5 lectures simultanées** — sonde `--concurrent 5` (segments distincts,
   départ synchronisé) + si possible 5 onglets ; noter succès 206, latences
   max, erreurs/`FloodWait` éventuels.
6. **Redémarrage** — `docker compose --profile localmongo restart app`,
   attendre le retour, relire le fichier et refaire un `probe stream` court ;
   refaire aussi un arrêt/redémarrage complet (`stop` puis `up -d`).
   Ne jamais utiliser `docker compose down -v` (détruit clés, données et journaux).
7. **Sauvegarde** — dans l'interface : **Back up now** jusqu'à confirmation,
   exporter la recovery key (§ ci-dessus) ; en local :
   `scripts/backup-mongo.sh` (mongodump + SHA-256) ; sauvegarder le volume data.
8. **Restauration (répétition)** — destination séparée ou, pour le dump local,
   `CONFIRM_RESTORE=tgdrive-prototype-restore scripts/restore-mongo.sh backups/<dump>.archive.gz`
   après vérification du SHA-256 ; pour l'archive `.tgdb`, suivre le flux
   « Storage recovery » de TGDrive vers une **base vide dédiée** ; vérifier
   catalogue + lecture du fichier dans les deux cas.

## Limites connues (doc TGDrive v2 + règles Telegram)

- Taille par fichier : Telegram décrit **2 Go** (comptes ordinaires) /
  **4 Go** (Premium) ; TGDrive découpe automatiquement au-delà et la lecture
  franchit les frontières de parties — à confirmer au test si > 2 Go visés.
- **Pas de chiffrement de bout en bout des octets** : les documents du canal
  ne sont pas chiffrés séparément (seules la capsule de recovery et les
  archives de base le sont). Le canal privé protège par l'accès au bot/compte,
  pas par du chiffrement des contenus.
- Aucune garantie de permanence : Telegram peut limiter/supprimer contenu ou
  compte ; les backups de base ne recréent pas des octets Telegram perdus.
- `FloodWait`/cooldowns Telegram possibles ; ajouter des bots ne contourne
  pas les limites (§ doc TGDrive).
- Le canal est **géré par l'application** : ne pas éditer/supprimer ses
  messages à la main, ne pas vider l'historique (lien de recovery inclus).
- MongoDB replica set requis (mono-nœud local suffisant pour le prototype,
  pas pour de la charge) ; le serveur TGDrive doit rester en marche et
  supporte le débit des lectures (proxy) — dimensionner bande passante/disque
  (staging/cache par défaut élevés, voir doc TGDrive).
- Reprise de position du lecteur = par navigateur : pas de synchronisation
  multi-appareils constatée dans la doc.

## Critères de décision suggérés

Go pour une suite seulement si : envoi/lecture/seek/reprise-concurrente OK
aux mesures, redémarrage sans perte, restauration répétée réussie avec la
seule recovery key, et risque Telegram accepté (compte dédié, originaux
conservés hors Telegram, pas de contenu du site copié sans base légale).
