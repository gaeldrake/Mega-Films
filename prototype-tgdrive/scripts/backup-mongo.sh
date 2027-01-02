#!/usr/bin/env bash
# Sauvegarde LOCALE du Mongo du prototype (mongodump) + manifeste SHA-256.
# Distincte de l'archive chiffrée .tgdb de TGDrive (faite dans l'interface,
# stockée dans le canal Telegram) : les deux se complètent, voir README.
set -euo pipefail
cd "$(dirname "$0")/.."

mkdir -p backups
stamp="$(date -u +%Y%m%dT%H%M%SZ)"
out="backups/mongo-proto-${stamp}.archive.gz"

echo "Dump Mongo (prototype uniquement) -> ${out}"
docker compose --profile localmongo exec -T mongo \
    mongodump --db tgdrive --archive --gzip > "${out}"

( cd backups && sha256sum "$(basename "${out}")" > "$(basename "${out}").sha256" )
echo "SHA-256 : $(cat "${out}.sha256")"
echo "Pensez aussi à : 1) Back up now dans l'interface TGDrive (archive .tgdb confirmée)"
echo "                  2) Storage & Backups -> Save recovery key (fichier hors serveur)"
echo "                  3) sauvegarde du volume tgdrive-proto-data (clés/sessions générées)"
