"""Fonctions utilitaires."""

import os
import re
import uuid
import secrets
from flask import current_app, abort
from PIL import Image
import bleach


def allowed_file(filename, file_type='image'):
    """Vérifie si l'extension du fichier est autorisée."""
    if '.' not in filename:
        return False
    ext = filename.rsplit('.', 1)[1].lower()
    type_map = {
        'image': current_app.config.get('ALLOWED_IMAGE_EXTENSIONS', set()),
        'video': current_app.config.get('ALLOWED_VIDEO_EXTENSIONS', set()),
        'audio': current_app.config.get('ALLOWED_AUDIO_EXTENSIONS', set()),
    }
    return ext in type_map.get(file_type, set())


def save_file(file, subfolder='', file_type='image', resize=None):
    """Sauvegarde un fichier uploadé et retourne le chemin."""
    if not file or not file.filename:
        return None

    if not allowed_file(file.filename, file_type):
        raise ValueError(f"Type de fichier non autorisé: {file.filename}")

    ext = file.filename.rsplit('.', 1)[1].lower()
    filename = f"{uuid.uuid4().hex}.{ext}"
    upload_dir = os.path.join(current_app.config['UPLOAD_FOLDER'], subfolder)
    os.makedirs(upload_dir, exist_ok=True)
    filepath = os.path.join(upload_dir, filename)

    file.save(filepath)

    # Vérifier qu'une image est réellement une image (en-tête/extension ne suffisent pas)
    if file_type == 'image':
        try:
            with Image.open(filepath) as img:
                img.verify()
        except Exception:
            os.remove(filepath)
            raise ValueError(f"Fichier image invalide: {file.filename}")

    # Redimensionner les images si nécessaire
    if file_type == 'image' and resize:
        try:
            img = Image.open(filepath)
            img.thumbnail(resize, Image.Resampling.LANCZOS)
            img.save(filepath, quality=85, optimize=True)
        except Exception:
            pass

    return f"uploads/{subfolder}/{filename}" if subfolder else f"uploads/{filename}"


def delete_file(filepath):
    """Supprime un fichier du système (sans sortir de static/)."""
    if filepath:
        static_root = os.path.realpath(current_app.static_folder)
        full_path = os.path.realpath(os.path.join(static_root, filepath))
        if os.path.commonpath([static_root, full_path]) == static_root and os.path.isfile(full_path):
            os.remove(full_path)
            return True
    return False


def sanitize_text(text, max_length=None):
    """Nettoie un texte utilisateur : retire tout HTML (protection XSS stockée)."""
    if text is None:
        return ''
    cleaned = bleach.clean(str(text), tags=[], attributes={}, strip=True)
    if max_length:
        cleaned = cleaned[:max_length]
    return cleaned


def generate_token():
    """Génère un token aléatoire sécurisé."""
    return secrets.token_urlsafe(32)


def validate_email(email):
    """Valide le format d'un email."""
    pattern = r'^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$'
    return bool(re.match(pattern, email))


def validate_password(password):
    """Valide la force d'un mot de passe."""
    if len(password) < 8:
        return False, "Le mot de passe doit contenir au moins 8 caractères."
    if not re.search(r'[A-Z]', password):
        return False, "Le mot de passe doit contenir au moins une majuscule."
    if not re.search(r'[a-z]', password):
        return False, "Le mot de passe doit contenir au moins une minuscule."
    if not re.search(r'[0-9]', password):
        return False, "Le mot de passe doit contenir au moins un chiffre."
    return True, "OK"


def paginate_query(query, page=1, per_page=None):
    """Pagine une requête SQLAlchemy."""
    per_page = per_page or current_app.config.get('ITEMS_PER_PAGE', 20)
    # Bornes strictes : évite les per_page absurdes (DoS) et les pages négatives.
    per_page = max(1, min(int(per_page), 100))
    page = max(1, int(page or 1))
    pagination = query.paginate(page=page, per_page=per_page, error_out=False)
    return {
        'items': pagination.items,
        'total': pagination.total,
        'pages': pagination.pages,
        'current_page': pagination.page,
        'per_page': per_page,
        'has_next': pagination.has_next,
        'has_prev': pagination.has_prev,
    }


def format_number(num):
    """Formate un nombre en version lisible (1K, 1M, etc.)."""
    if num >= 1_000_000:
        return f"{num / 1_000_000:.1f}M"
    if num >= 1_000:
        return f"{num / 1_000:.1f}K"
    return str(num)


def get_object_or_404(model, ident):
    """Session.get() + 404 propre (remplace l'API legacy Query.get_or_404)."""
    from ..extensions import db
    obj = db.session.get(model, ident)
    if obj is None:
        abort(404)
    return obj
