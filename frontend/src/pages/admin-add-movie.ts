/**
 * Page admin SPA `admin-add-movie` : contenu repris à l'identique de
 * l'ancien `frontend/admin/add-movie.html`, enveloppé dans les partials admin d'origine
 * (sidebar + topbar), logique dans `../admin-add-movie-page.ts`.
 */

import { mountPage } from "../admin-add-movie-page";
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
  <div class="page-title"><h1>Ajouter un film / série</h1><p>Remplissez les informations du contenu</p></div>
  <a href="/admin/movies" class="btn btn-outline"><i class="fas fa-arrow-left"></i> Retour</a>
</div>

<p id="formError" style="display:none;color:var(--danger);margin-bottom:16px;"></p>

<div class="form-panel" style="margin-bottom:var(--space-20);">
        <div class="form-panel-header"><i class="fas fa-database"></i><h3>Importer depuis TMDB</h3></div>
        <div class="form-panel-body">
          <p id="tmdbStatus" style="color:var(--text-muted);font-size:var(--font-size-sm);margin-bottom:12px;">Vérification de la configuration TMDB…</p>
          <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;">
            <input type="text" id="tmdbQuery" class="admin-input" placeholder="Rechercher un film ou une série sur TMDB…" style="flex:2;min-width:220px;">
            <select id="tmdbType" class="admin-select" style="flex:1;min-width:140px;">
              <option value="movie">Film</option>
              <option value="tv">Série</option>
            </select>
            <button type="button" class="btn btn-primary" id="tmdbSearchBtn">Rechercher</button>
          </div>
          <div id="tmdbResults" style="margin-top:12px;"></div>
          <div id="tmdbPreview" style="margin-top:12px;"></div>
          <p id="tmdbAttribution" style="color:var(--text-muted);font-size:var(--font-size-sm);margin-top:12px;"></p>
        </div>
      </div>

<form method="POST" action="/api/movies" enctype="multipart/form-data" id="addMovieForm">
  <div style="display:grid;grid-template-columns:2fr 1fr;gap:var(--space-20);align-items:start;">

    <div style="display:flex;flex-direction:column;gap:var(--space-20);">
      <div class="form-panel">
        <div class="form-panel-header"><i class="fas fa-film"></i><h3>Informations principales</h3></div>
        <div class="form-panel-body">
          <div class="form-grid">
            <div style="grid-column:1/-1;">
              <label class="form-label">Titre <span class="required">*</span></label>
              <input type="text" name="title" class="admin-input" placeholder="Ex: Dune: Partie Deux" required autofocus id="fTitle">
            </div>
            <div>
              <label class="form-label">Type</label>
              <select name="content_type" class="admin-select" id="fContentType">
                <option value="movie">Film</option>
                <option value="series">Série</option>
                <option value="documentary">Documentaire</option>
              </select>
            </div>
            <div>
              <label class="form-label">Accès</label>
              <select name="access_type" class="admin-select" id="fAccessType">
                <option value="free">Gratuit</option>
                <option value="premium">Premium</option>
              </select>
            </div>
            <div style="grid-column:1/-1;">
              <label class="form-label">Description</label>
              <textarea name="description" class="admin-textarea" placeholder="Synopsis..." id="fDescription"></textarea>
            </div>
          </div>
        </div>
      </div>

      <div class="form-panel">
        <div class="form-panel-header"><i class="fas fa-info"></i><h3>Détails</h3></div>
        <div class="form-panel-body">
          <div class="form-grid cols-3">
            <div>
              <label class="form-label">Année</label>
              <input type="number" name="year" class="admin-input" value="2024" min="1900" max="2030" id="fYear">
            </div>
            <div>
              <label class="form-label">Durée (min)</label>
              <input type="number" name="duration" class="admin-input" placeholder="120" min="1" id="fDuration">
            </div>
            <div>
              <label class="form-label">Qualité</label>
              <select name="quality" class="admin-select" id="fQuality">
                <option value="SD">SD</option>
                <option value="HD" selected>HD</option>
                <option value="FHD">FHD</option>
                <option value="4K">4K</option>
              </select>
            </div>
            <div style="grid-column:1/-1;">
              <label class="form-label">Réalisateur</label>
              <input type="text" name="director" class="admin-input" placeholder="Nom du réalisateur" id="fDirector">
            </div>
          </div>
        </div>
      </div>

      <div class="form-panel">
        <div class="form-panel-header"><i class="fas fa-tag"></i><h3>Genres</h3></div>
        <div class="form-panel-body">
          <div style="display:flex;flex-wrap:wrap;gap:var(--space-10);" id="genresContainer">
            <p style="color:var(--text-muted);font-size:var(--font-size-sm);">Chargement...</p>
          </div>
        </div>
      </div>
    </div>

    <div style="display:flex;flex-direction:column;gap:var(--space-20);">
      <div class="form-panel">
        <div class="form-panel-header"><i class="fas fa-image"></i><h3>Affiche</h3></div>
        <div class="form-panel-body">
          <div id="posterPreview" style="width:100%;aspect-ratio:2/3;background:var(--bg-elevated);border:var(--border-width) solid var(--border);border-radius:var(--radius);overflow:hidden;margin-bottom:14px;display:flex;align-items:center;justify-content:center;">
            <i class="fas fa-image" style="font-size:var(--font-size-page);opacity:0.3;color:var(--text-muted);"></i>
          </div>
          <label class="form-label">Fichier affiche</label>
          <input type="file" name="poster" accept="image/*" class="admin-input" style="padding:var(--space-8);" id="fPoster">
        </div>
      </div>

      <div class="form-panel">
        <div class="form-panel-header"><i class="fas fa-toggle-on"></i><h3>Visibilité</h3></div>
        <div class="form-panel-body">
          <div style="display:flex;flex-direction:column;gap:var(--space-10);">
            <label style="display:flex;align-items:center;justify-content:space-between;padding:var(--space-10) var(--space-14);background:var(--bg-elevated);border:var(--border-width) solid var(--border);border-radius:var(--radius);cursor:pointer;">
              <span style="font-size:var(--font-size-sm);font-weight:600;">Publié</span>
              <input type="checkbox" name="is_published" value="on" checked style="width:16px;height:16px;accent-color:var(--primary);cursor:pointer;" id="fIsPublished">
            </label>
            <label style="display:flex;align-items:center;justify-content:space-between;padding:var(--space-10) var(--space-14);background:var(--bg-elevated);border:var(--border-width) solid var(--border);border-radius:var(--radius);cursor:pointer;">
              <span style="font-size:var(--font-size-sm);font-weight:600;">Mis en avant</span>
              <input type="checkbox" name="is_featured" value="on" style="width:16px;height:16px;accent-color:var(--primary);cursor:pointer;" id="fIsFeatured">
            </label>
            <label style="display:flex;align-items:center;justify-content:space-between;padding:var(--space-10) var(--space-14);background:var(--bg-elevated);border:var(--border-width) solid var(--border);border-radius:var(--radius);cursor:pointer;">
              <span style="font-size:var(--font-size-sm);font-weight:600;">Tendance</span>
              <input type="checkbox" name="is_trending" value="on" style="width:16px;height:16px;accent-color:var(--primary);cursor:pointer;" id="fIsTrending">
            </label>
          </div>
        </div>
      </div>

      <button type="submit" class="btn btn-primary w-full" style="justify-content:center;padding:var(--space-14);" id="submitBtn">
        <i class="fas fa-plus-circle"></i> Ajouter le film
      </button>
      <a href="/admin/movies" class="btn btn-outline w-full" style="justify-content:center;">Annuler</a>
    </div>

  </div>
</form>

<style>@media (max-width:900px) { form > div { grid-template-columns: 1fr !important; } }</style>
</div>${adminClose}`;

export async function mount(ctx: PageContext): Promise<(() => void) | void> {
  document.title = 'Ajouter un film — Mega Films';
  ctx.root.innerHTML = HTML;
  return mountPage(ctx);
}
