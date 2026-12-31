# Intégrations externes — conditions et conception

État vérifié lors de l'implémentation (décembre 2026) — à reconfirmer
avant chaque phase. Principes communs à toutes les intégrations :

- **Un module par service** dans `backend/app/integrations/` (`tmdb.py`,
  puis `theintrodb.py`, `opensubtitles.py`, `trakt.py`), adossés à la
  base commune `base.py` : cache mémoire TTL, quota auto-imposé (fenêtre
  glissante), délai d'expiration sur chaque appel, exceptions typées.
- **Clés uniquement dans `backend/.env`** (`backend/config.py`), jamais
  dans le frontend, jamais renvoyées par l'API.
- **Dégradation gracieuse** : service non configuré ou en panne ⇒ réponse
  503 avec code stable côté admin, le site public continue de fonctionner.
- Pas de FastAPI/React/Telegram : Flask + le frontend Vite/TS existants.

## 1. TMDB — implémenté (phase 1)

Sources : <https://developer.themoviedb.org/docs/faq>,
<https://www.themoviedb.org/api-terms-of-use>,
<https://developer.themoviedb.org/docs/rate-limiting>

- Clé v3 (`TMDB_API_KEY`) ou jeton Read Access Token v4
  (`TMDB_ACCESS_TOKEN`, Bearer — recommandé). Limite haute par IP, pas de
  quota strict ; HTTP 429 à respecter (notre plafond interne par défaut :
  60 req/min, configurable).
- **Attribution obligatoire** : mention « This product uses the TMDB API
  but is not endorsed or certified by TMDB » affichée dans le pied de page
  du site et dans le panneau admin ; logo TMDB si utilisé, moins
  proéminent que celui du site.
- **Usage commercial = accord écrit séparé avec TMDB** requis.
- Pas d'usage pour entraîner des modèles d'IA/ML.
- Implémentation : `app/integrations/tmdb.py` (recherche `/search/movie|tv`,
  détails `/movie|tv/{id}`, images `image.tmdb.org`), routes admin
  `/api/admin/tmdb/{status,search,preview/<id>,import}`.
  Import avec aperçu comparatif champ par champ : un champ local vide est
  rempli, un champ déjà rempli (modification de l'admin) n'est remplacé
  que si la case correspondante est cochée. Lien stocké sur `movies`
  (`tmdb_id`, `tmdb_media_type`, `tmdb_last_synced_at`, migration
  `e7f8a9b0c1d2`). Une fiche créée par import est en brouillon
  (`is_published=False`) sauf demande explicite.

Variables : `TMDB_ACCESS_TOKEN` ou `TMDB_API_KEY`, `TMDB_LANGUAGE`
(défaut `fr-FR`), `TMDB_TIMEOUT_SECONDS` (5), `TMDB_CACHE_TTL_SECONDS`
(3600), `TMDB_MAX_REQUESTS_PER_MINUTE` (60).

## 2. TheIntroDB — phase 2 (à valider)

Sources : <https://theintrodb.org/docs>, <https://theintrodb.org/docs/faq>

- API v4 (`api.theintrodb.org/v4`), clé en `Authorization: Bearer`.
  Identification par `tvdb_id`, sinon `tmdb_id`, sinon `imdb_id` ;
  matching par durée vidéo (`duration_ms`) pour choisir la bonne version.
- Quotas (compte authentifié) : `/media` 120 req/10 s et 100 000/jour ;
  anonyme : 30 req/10 s et 5 000/jour par IP.
- **Point d'attention licence** : l'usage personnel/client est libre ;
  un serveur multimédia peut chercher et mettre en cache des repères pour
  la bibliothèque de son propre utilisateur sans redistribution. L'usage
  commercial ou à grande échelle côté serveur doit être discuté
  (`commercial@theintrodb.org`). Décision à prendre avant la phase 2 :
  périmètre d'usage de Mega Films.
- Prévu : bouton « Passer l'intro » affiché **uniquement** si des repères
  (`intro`, `recap`, `credits`) existent pour le contenu/épisode lu ;
  repères stockés en base (migration dédiée), aucun bouton sinon.

## 3. OpenSubtitles — phase 3 (à valider)

Source : <https://opensubtitles.stoplight.io/docs/opensubtitles-api>

- Clé applicative obligatoire sur chaque requête (header `Api-Key`, une
  clé par application, côté développeur uniquement).
- Recherche illimitée ; téléchargement limité : 5/24 h par IP en anonyme,
  20 (utilisateur inscrit) à 1000 (VIP) par jour selon le rang du compte
  authentifié. Débit global : 5 req/s par IP.
- Prévu : recherche depuis l'admin (`/api/admin/subtitles/...`), choix
  d'un sous-titre par langue/title, téléchargement du fichier puis
  **conversion SRT → WebVTT** (timestamps virgule/point, balises) et
  stockage servi par l'endpoint lecteur existant. Compteur de
  téléchargements respecté (cache + quota, jamais de re-téléchargement
  inutile).

## 4. Trakt — phase 4 (à valider, opt-in)

Sources : <https://developer.trakt.tv/docs/authentication-oauth>,
<https://developer.trakt.tv/docs/rate-limiting>

- OAuth 2.0 Authorization Code (`auth.trakt.tv/oauth/authorize` →
  `.../oauth/token`) ; chaque appel API envoie `trakt-api-key` et, pour
  les données utilisateur, `Authorization: Bearer <token utilisateur>`.
- Limites standard actuelles : 500 appels GET / 5 min (authentifié comme
  non authentifié), 1 écriture/s ; lire `X-Ratelimit` / `Retry-After`
  plutôt que coder en dur.
- Prévu : **synchronisation facultative, uniquement après consentement
  explicite** de l'utilisateur (page compte : connecter/déconnecter
  Trakt) ; jetons stockés côté serveur uniquement, révocables ; sync
  watchlist/historique/progression par profil, jamais d'activation
  automatique.
