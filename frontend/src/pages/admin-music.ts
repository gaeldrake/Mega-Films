/**
 * Page admin SPA `admin-music` : contenu repris à l'identique de
 * l'ancien `frontend/admin/music.html`, enveloppé dans les partials admin d'origine
 * (sidebar + topbar), logique dans `../admin-music-page.ts`.
 */

import { mountPage } from "../admin-music-page";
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
  <div class="page-title">
    <h1>Gestion Musique</h1>
    <p id="totalTracksLabel"></p>
  </div>
  <a href="/admin/music/add" class="btn btn-primary"><i class="fas fa-plus"></i> Ajouter une piste</a>
</div>

<div class="table-card">
  <div class="table-header">
    <h3><i class="fas fa-music" style="color:var(--accent);margin-right:8px;"></i>Toutes les pistes</h3>
  </div>
  <div style="overflow-x:auto;">
    <table class="admin-table">
      <thead>
        <tr><th>Piste</th><th>Artiste</th><th>Durée</th><th>Accès</th><th>Écoutes</th><th>Tendance</th><th>Actions</th></tr>
      </thead>
      <tbody id="tracksBody"></tbody>
    </table>
  </div>

  <div class="table-footer" id="tableFooter" style="display:none;">
    <p id="pageInfo"></p>
    <div class="pagination" id="paginationBar"></div>
  </div>
</div>
</div>${adminClose}`;

export async function mount(ctx: PageContext): Promise<(() => void) | void> {
  document.title = 'Gestion Musique — Mega Films';
  ctx.root.innerHTML = HTML;
  return mountPage(ctx);
}
