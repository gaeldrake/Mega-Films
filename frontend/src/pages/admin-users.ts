/**
 * Page admin SPA `admin-users` : contenu repris à l'identique de
 * l'ancien `frontend/admin/users.html`, enveloppé dans les partials admin d'origine
 * (sidebar + topbar), logique dans `../admin-users-page.ts`.
 */

import { mountPage } from "../admin-users-page";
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
    <h1>Utilisateurs</h1>
    <p id="totalUsersLabel"></p>
  </div>
</div>

<div class="table-card">
  <div class="table-header">
    <h3><i class="fas fa-users" style="color:var(--primary-light);margin-right:8px;"></i>Liste des utilisateurs</h3>
    <div class="table-filters">
      <form method="GET" action="/admin/users" style="display:flex;gap:var(--space-8);flex-wrap:wrap;" id="usersFilterForm">
        <select name="plan" class="admin-select" style="width:auto;padding:var(--space-7) var(--space-12);" id="planSelect">
          <option value="">Tous les plans</option>
          <option value="free">Gratuit</option>
          <option value="premium">Premium</option>
          <option value="family">Family</option>
        </select>
        <div style="position:relative;">
          <input type="text" name="search" class="admin-input" placeholder="Rechercher..." value=""
                 style="padding-left:34px;width:220px;" id="searchInput">
          <i class="fas fa-search" style="position:absolute;left:11px;top:50%;transform:translateY(-50%);color:var(--text-muted);font-size:var(--font-size-xs);"></i>
        </div>
        <button type="submit" class="btn btn-outline btn-sm"><i class="fas fa-search"></i></button>
      </form>
    </div>
  </div>

  <div style="overflow-x:auto;">
    <table class="admin-table">
      <thead>
        <tr><th>Utilisateur</th><th>Email</th><th>Plan</th><th>Statut</th><th>Inscrit le</th><th>Actions</th></tr>
      </thead>
      <tbody id="usersBody"></tbody>
    </table>
  </div>

  <div class="table-footer" id="tableFooter" style="display:none;">
    <p id="pageInfo"></p>
    <div class="pagination" id="paginationBar"></div>
  </div>
</div>
</div>${adminClose}`;

export async function mount(ctx: PageContext): Promise<(() => void) | void> {
  document.title = 'Gestion Utilisateurs — Mega Films';
  ctx.root.innerHTML = HTML;
  return mountPage(ctx);
}
