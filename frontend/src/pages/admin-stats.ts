/**
 * Page admin SPA `admin-stats` : contenu repris à l'identique de
 * l'ancien `frontend/admin/stats.html`, enveloppé dans les partials admin d'origine
 * (sidebar + topbar), logique dans `../admin-stats-page.ts`.
 */

import { mountPage } from "../admin-stats-page";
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
    <h1>Statistiques</h1>
    <p>Vue d'ensemble des performances de la plateforme</p>
  </div>
</div>

<!-- KPI Cards -->
<div class="stats-grid">
  <div class="stat-card blue">
    <div class="stat-icon blue"><i class="fas fa-eye"></i></div>
    <div class="stat-info">
      <div class="stat-number blue" id="kpiTotalViews">0</div>
      <div class="stat-label">Vues totales</div>
    </div>
  </div>
  <div class="stat-card teal">
    <div class="stat-icon teal"><i class="fas fa-headphones"></i></div>
    <div class="stat-info">
      <div class="stat-number teal" id="kpiTotalPlays">0</div>
      <div class="stat-label">Écoutes musicales</div>
    </div>
  </div>
  <div class="stat-card orange">
    <div class="stat-icon orange"><i class="fas fa-user-plus"></i></div>
    <div class="stat-info">
      <div class="stat-number orange" id="kpiNewUsers">0</div>
      <div class="stat-label">Nouveaux (30 jours)</div>
    </div>
  </div>
  <div class="stat-card red">
    <div class="stat-icon red"><i class="fas fa-euro-sign"></i></div>
    <div class="stat-info">
      <div class="stat-number red" id="kpiRevenue">0€</div>
      <div class="stat-label">Revenus estimés</div>
    </div>
  </div>
</div>

<div style="display:grid;grid-template-columns:2fr 1fr;gap:var(--space-20);margin-bottom:20px;">

  <!-- Activité journalière simulée -->
  <div class="chart-card">
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:20px;">
      <h3><i class="fas fa-chart-bar" style="color:var(--primary-light);margin-right:8px;"></i>Activité (30 jours)</h3>
      <div style="display:flex;gap:var(--space-16);font-size:var(--font-size-xs);">
        <span><span style="width:10px;height:3px;background:var(--primary);border-radius:var(--radius-2);display:inline-block;vertical-align:middle;margin-right:4px;"></span>Vues</span>
        <span><span style="width:10px;height:3px;background:var(--accent);border-radius:var(--radius-2);display:inline-block;vertical-align:middle;margin-right:4px;"></span>Écoutes</span>
      </div>
    </div>
    <div style="display:flex;align-items:flex-end;gap:var(--space-4);height:120px;" id="actChart"></div>
    <div style="display:flex;justify-content:space-between;margin-top:6px;font-size:var(--font-size-2xs);color:var(--text-muted);">
      <span>J-30</span><span>J-20</span><span>J-10</span><span>Aujourd'hui</span>
    </div>
  </div>

  <!-- Répartition plans -->
  <div class="chart-card">
    <h3 style="margin-bottom:20px;"><i class="fas fa-users" style="color:var(--warning);margin-right:8px;"></i>Répartition utilisateurs</h3>
    <div id="planDistribution"></div>

    <div style="margin-top:20px;padding-top:16px;border-top:var(--border-width) solid var(--border);display:grid;grid-template-columns:1fr 1fr;gap:var(--space-10);">
      <div style="text-align:center;">
        <div style="font-size:var(--font-size-xl);font-weight:800;font-family:var(--font-display);color:var(--primary-light);" id="sideMovies">0</div>
        <div style="font-size:var(--font-size-2xs);color:var(--text-muted);">Films</div>
      </div>
      <div style="text-align:center;">
        <div style="font-size:var(--font-size-xl);font-weight:800;font-family:var(--font-display);color:var(--accent);" id="sideTracks">0</div>
        <div style="font-size:var(--font-size-2xs);color:var(--text-muted);">Pistes</div>
      </div>
    </div>
  </div>
</div>

<!-- Top Content -->
<div style="display:grid;grid-template-columns:1fr 1fr;gap:var(--space-20);">

  <div class="table-card">
    <div class="table-header">
      <h3><i class="fas fa-fire" style="color:var(--danger);margin-right:8px;"></i>Top 10 Films</h3>
    </div>
    <table class="admin-table">
      <thead><tr><th>#</th><th>Film</th><th>Vues</th><th>Note</th></tr></thead>
      <tbody id="topMoviesBody"></tbody>
    </table>
  </div>

  <div class="table-card">
    <div class="table-header">
      <h3><i class="fas fa-music" style="color:var(--accent);margin-right:8px;"></i>Top 10 Pistes</h3>
    </div>
    <table class="admin-table">
      <thead><tr><th>#</th><th>Piste</th><th>Écoutes</th><th>Accès</th></tr></thead>
      <tbody id="topTracksBody"></tbody>
    </table>
  </div>
</div>
</div>${adminClose}`;

export async function mount(ctx: PageContext): Promise<(() => void) | void> {
  document.title = 'Statistiques — Mega Films';
  ctx.root.innerHTML = HTML;
  return mountPage(ctx);
}
