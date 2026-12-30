/**
 * Page admin SPA `admin-add-track` : contenu repris à l'identique de
 * l'ancien `frontend/admin/add-track.html`, enveloppé dans les partials admin d'origine
 * (sidebar + topbar), logique dans `../admin-add-track-page.ts`.
 */

import { mountPage } from "../admin-add-track-page";
import adminClose from "../../partials/admin-close.html?raw";
import adminOpen from "../../partials/admin-open.html?raw";
import type { PageContext } from "../router";

const HTML = `${adminOpen}<div id="adminLoading" style="text-align:center;padding:var(--space-60);color:var(--text-muted);">
    <i class="fas fa-spinner fa-spin" style="font-size:var(--font-size-page);"></i>
    <p style="margin-top:12px;">Chargement...</p>
</div>

<div id="adminError" style="display:none;text-align:center;padding:var(--space-60);color:var(--text-muted);">
    <i class="fas fa-exclamation-circle" style="font-size:var(--font-size-page);"></i>
    <p style="margin-top:12px;" id="adminErrorMessage">Impossible de charger les données.</p>
    <button type="button" class="btn btn-outline btn-sm" style="margin-top:12px;" id="adminRetryBtn">Réessayer</button>
</div>

<div id="adminContent" style="display:none;">
<div class="page-header">
  <div class="page-title"><h1>Ajouter une piste musicale</h1></div>
  <a href="/admin/music" class="btn btn-outline"><i class="fas fa-arrow-left"></i> Retour</a>
</div>

<p id="formError" style="display:none;color:var(--danger);margin-bottom:16px;"></p>

<form method="POST" action="/api/music/tracks" enctype="multipart/form-data" id="addTrackForm">
  <div style="display:grid;grid-template-columns:2fr 1fr;gap:var(--space-20);align-items:start;">

    <div style="display:flex;flex-direction:column;gap:var(--space-20);">
      <div class="form-panel">
        <div class="form-panel-header"><i class="fas fa-music"></i><h3>Informations principales</h3></div>
        <div class="form-panel-body">
          <div class="form-grid">
            <div style="grid-column:1/-1;">
              <label class="form-label">Titre <span class="required">*</span></label>
              <input type="text" name="title" class="admin-input" placeholder="Ex: Blinding Lights" required autofocus id="fTitle">
            </div>
            <div>
              <label class="form-label">Nom de l'artiste <span class="required">*</span></label>
              <input type="text" name="artist_name" class="admin-input" placeholder="Ex: The Weeknd" required
                     list="artists-list" id="fArtistName">
              <datalist id="artists-list"></datalist>
              <div class="form-hint">Artiste existant ou nouveau (sera créé automatiquement)</div>
            </div>
            <div>
              <label class="form-label">Accès</label>
              <select name="access_type" class="admin-select" id="fAccessType">
                <option value="free">Gratuit</option>
                <option value="premium">Premium</option>
              </select>
            </div>
            <div>
              <label class="form-label">Durée (secondes)</label>
              <input type="number" name="duration" class="admin-input" placeholder="213" min="1" id="fDuration">
              <div class="form-hint" id="durationHint">—</div>
            </div>
            <div>
              <label class="form-label">Tendance</label>
              <label style="display:flex;align-items:center;gap:var(--space-8);padding:var(--space-10) var(--space-14);background:var(--bg-elevated);border:var(--border-width) solid var(--border);border-radius:var(--radius);cursor:pointer;margin-top:0;">
                <input type="checkbox" name="is_trending" value="on" style="accent-color:var(--primary);width:16px;height:16px;" id="fIsTrending">
                <span style="font-size:var(--font-size-sm);">Marquer comme tendance</span>
              </label>
            </div>
          </div>
        </div>
      </div>

      <div class="form-panel">
        <div class="form-panel-header"><i class="fas fa-file-audio"></i><h3>Fichier audio</h3></div>
        <div class="form-panel-body">
          <label class="form-label">Fichier audio (MP3, WAV, AAC…)</label>
          <input type="file" name="audio" accept="audio/*" class="admin-input" style="padding:var(--space-8);" id="fAudio">
          <div class="form-hint">Max 50 MB</div>
        </div>
      </div>
    </div>

    <div style="display:flex;flex-direction:column;gap:var(--space-20);">
      <div class="form-panel">
        <div class="form-panel-header"><i class="fas fa-image"></i><h3>Pochette</h3></div>
        <div class="form-panel-body">
          <div id="coverPreview" style="width:100%;aspect-ratio:1;background:var(--bg-elevated);border:var(--border-width) solid var(--border);border-radius:var(--radius);overflow:hidden;margin-bottom:14px;display:flex;align-items:center;justify-content:center;">
            <i class="fas fa-music" style="font-size:var(--font-size-page);opacity:0.3;color:var(--text-muted);"></i>
          </div>
          <label class="form-label">Fichier pochette</label>
          <input type="file" name="cover" accept="image/*" class="admin-input" style="padding:var(--space-8);" id="fCover">
        </div>
      </div>

      <button type="submit" class="btn btn-primary w-full" style="justify-content:center;padding:var(--space-14);" id="submitBtn">
        <i class="fas fa-plus-circle"></i> Ajouter la piste
      </button>
      <a href="/admin/music" class="btn btn-outline w-full" style="justify-content:center;">Annuler</a>
    </div>

  </div>
</form>

<style>@media (max-width:900px) { form > div { grid-template-columns: 1fr !important; } }</style>
</div>${adminClose}`;

export async function mount(ctx: PageContext): Promise<(() => void) | void> {
  document.title = 'Ajouter une piste — Mega Films';
  ctx.root.innerHTML = HTML;
  return mountPage(ctx);
}
