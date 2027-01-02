#!/usr/bin/env bash
# Génère une courte vidéo d'essai 100 % locale (mire + tonalité), dont les droits
# sont évidents : aucun contenu tiers. À n'utiliser que si vous ne voulez pas
# fournir votre propre fichier ; sinon, copiez votre vidéo à droits détenus ici
# et sautez ce script (l'upload de test doit porter sur un fichier à vous).
set -euo pipefail
cd "$(dirname "$0")/.."

out="${1:-test-video.mp4}"
if [[ -f "${out}" && "${FORCE:-}" != "1" ]]; then
    echo "Refus d'écraser ${out} (FORCE=1 pour forcer)." >&2
    exit 2
fi
command -v ffmpeg >/dev/null || { echo "ffmpeg introuvable : installez-le ou fournissez votre propre vidéo." >&2; exit 1; }

ffmpeg -y -f lavfi -i "testsrc2=size=1280x720:rate=30:duration=12" \
       -f lavfi -i "sine=frequency=440:duration=12" \
       -c:v libx264 -pix_fmt yuv420p -crf 23 -c:a aac -shortest \
       -metadata title="TGDrive prototype test - generated locally" \
       "${out}"
echo "Créé : ${out}"
sha256sum "${out}"
ls -l "${out}"
