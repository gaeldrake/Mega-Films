/**
 * Page admin SPA `admin-dashboard` : contenu repris à l'identique de
 * l'ancien `frontend/admin/dashboard.html`, enveloppé dans les partials admin d'origine
 * (sidebar + topbar), logique dans `../admin-dashboard-page.ts`.
 */

import { mountPage } from "../admin-dashboard-page";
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
    <h1>Tableau de bord</h1>
    <p>Bienvenue, <span id="welcomeUsername"></span> — Voici l'état de la plateforme.</p>
  </div>
  <div style="display:flex;gap:var(--space-10);flex-wrap:wrap;">
    <a href="/admin/movies/add" class="btn btn-outline btn-sm"><i class="fas fa-plus"></i> Film</a>
    <a href="/admin/music/add" class="btn btn-primary btn-sm"><i class="fas fa-music"></i> Piste</a>
  </div>
</div>

<!-- STATS -->
<div class="stats-grid">
  <div class="stat-card blue">
    <div class="stat-icon blue"><i class="fas fa-users"></i></div>
    <div class="stat-info">
      <div class="stat-number blue" id="statTotalUsers">0</div>
      <div class="stat-label">Utilisateurs</div>
    </div>
  </div>
  <div class="stat-card teal">
    <div class="stat-icon teal"><i class="fas fa-film"></i></div>
    <div class="stat-info">
      <div class="stat-number teal" id="statTotalMovies">0</div>
      <div class="stat-label">Films & Séries</div>
    </div>
  </div>
  <div class="stat-card orange">
    <div class="stat-icon orange"><i class="fas fa-crown"></i></div>
    <div class="stat-info">
      <div class="stat-number orange" id="statPremiumUsers">0</div>
      <div class="stat-label">Abonnés Premium</div>
    </div>
  </div>
  <div class="stat-card red">
    <div class="stat-icon red"><i class="fas fa-music"></i></div>
    <div class="stat-info">
      <div class="stat-number red" id="statTotalTracks">0</div>
      <div class="stat-label">Pistes musicales</div>
    </div>
  </div>
</div>

<!-- QUICK ACTIONS -->
<div class="quick-actions">
  <a href="/admin/movies/add" class="quick-action">
    <i class="fas fa-film" style="color:var(--primary-light);"></i><span>Ajouter Film</span>
  </a>
  <a href="/admin/music/add" class="quick-action">
    <i class="fas fa-music" style="color:var(--accent);"></i><span>Ajouter Piste</span>
  </a>
  <a href="/admin/users" class="quick-action">
    <i class="fas fa-user-edit" style="color:var(--warning);"></i><span>Utilisateurs</span>
  </a>
  <a href="/admin/movies" class="quick-action">
    <i class="fas fa-list" style="color:var(--success);"></i><span>Catalogue</span>
  </a>
  <a href="/admin/stats" class="quick-action">
    <i class="fas fa-chart-line" style="color:var(--accent);"></i><span>Statistiques</span>
  </a>
  <a href="/" target="_blank" class="quick-action">
    <i class="fas fa-external-link-alt" style="color:var(--text-muted);"></i><span>Voir le site</span>
  </a>
</div>

<div style="display:grid;grid-template-columns:2fr 1fr;gap:var(--space-20);align-items:start;">

  <!-- Derniers inscrits -->
  <div class="table-card">
    <div class="table-header">
      <h3><i class="fas fa-user-clock" style="color:var(--primary-light);margin-right:8px;"></i>Derniers inscrits</h3>
      <a href="/admin/users" class="btn btn-outline btn-sm">Voir tout</a>
    </div>
    <div style="overflow-x:auto;">
      <table class="admin-table">
        <thead><tr><th>Utilisateur</th><th>Email</th><th>Plan</th><th>Inscrit le</th></tr></thead>
        <tbody id="recentUsersBody"></tbody>
      </table>
    </div>
  </div>

  <!-- Sidebar stats -->
  <div style="display:flex;flex-direction:column;gap:var(--space-18);">

    <div class="chart-card">
      <h3><i class="fas fa-euro-sign" style="color:var(--success);margin-right:8px;"></i>Revenus du mois</h3>
      <div style="font-size:var(--font-size-3xl);font-weight:800;font-family:var(--font-display);color:var(--success);margin:var(--space-12) 0;" id="monthlyRevenue">
        0€
      </div>
      <div style="font-size:var(--font-size-xs);color:var(--text-muted);">Paiements complétés ce mois</div>
    </div>

    <div class="chart-card">
      <h3 style="margin-bottom:14px;"><i class="fas fa-pie-chart" style="color:var(--primary-light);margin-right:8px;"></i>Répartition plans</h3>
      <div id="planDistribution"></div>
    </div>

    <div class="chart-card" style="padding:var(--space-18);">
      <h3 style="margin-bottom:14px;"><i class="fas fa-fire" style="color:var(--danger);margin-right:8px;"></i>Top Films</h3>
      <div id="topMoviesList"></div>
    </div>

  </div>
</div>

<!-- Films récents -->
<div class="table-card" style="margin-top:20px;">
  <div class="table-header">
    <h3><i class="fas fa-film" style="color:var(--accent);margin-right:8px;"></i>Films populaires</h3>
    <div style="display:flex;gap:var(--space-8);">
      <a href="/admin/movies/add" class="btn btn-primary btn-sm"><i class="fas fa-plus"></i> Ajouter</a>
      <a href="/admin/movies" class="btn btn-outline btn-sm">Voir tout</a>
    </div>
  </div>
  <div style="overflow-x:auto;">
    <table class="admin-table">
      <thead>
        <tr><th>Film</th><th>Année</th><th>Qualité</th><th>Accès</th><th>Vues</th><th>Note</th><th>Actions</th></tr>
      </thead>
      <tbody id="popularMoviesBody"></tbody>
    </table>
  </div>
</div>
</div>${adminClose}`;

export async function mount(ctx: PageContext): Promise<(() => void) | void> {
  document.title = 'Tableau de bord — Mega Films';
  ctx.root.innerHTML = HTML;
  return mountPage(ctx);
}
