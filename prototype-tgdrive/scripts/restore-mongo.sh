#!/usr/bin/env bash
# Restauration du dump Mongo LOCAL du prototype (scripts/backup-mongo.sh).
# Garde-fou : refuse de tourner sans confirmation explicite, car --drop remplace
# la base tgdrive du prototype. NE fait pas toucher aux volumes de données
# TGDrive (clés/sessions) ni à quoi que ce soit de Mega Films.
set -euo pipefail
cd "$(dirname "$0")/.."

archive="${1:-}"
if [[ -z "${archive}" || ! -f "${archive}" ]]; then
    echo "Usage : CONFIRM_RESTORE=tgdrive-prototype-restore $0 backups/mongo-proto-AAAA.archive.gz" >&2
    exit 2
fi
if [[ "${CONFIRM_RESTORE:-}" != "tgdrive-prototype-restore" ]]; then
    echo "Refus : CONFIRM_RESTORE=tgdrive-prototype-restore requis (la base du prototype sera remplacée, --drop)." >&2
    exit 2
fi

# Vérifier le manifeste si présent.
if [[ -f "${archive}.sha256" ]]; then
    ( cd "$(dirname "${archive}")" && sha256sum -c "$(basename "${archive}").sha256" )
fi

echo "Arrêt de l'app du prototype (Mongo reste en marche)…"
docker compose --profile localmongo stop app || true
echo "Restauration de ${archive} dans la base tgdrive du prototype (--drop)…"
docker compose --profile localmongo exec -T mongo mongorestore --drop --archive --gzip < "${archive}"
echo "Redémarrage de l'app…"
docker compose --profile localmongo up -d app
echo "Vérifiez ensuite dans l'interface : catalogue présent, fichier de test lisible (étape « restauration » du protocole)."
