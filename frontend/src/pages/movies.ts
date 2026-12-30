/**
 * Page SPA `movies` : markup repris à l'identique de l'ancien
 * `frontend/movies.html`, logique dans `../movies-page.ts` (chargée paresseusement).
 */

import { mountPage } from "../movies-page";
import type { PageContext } from "../router";

const HTML = `<section class="catalog-page">
    <div class="container">
        <div class="section-header" style="text-align:left;">
            <h2><i class="fas fa-film" style="color:var(--primary)"></i> Films & Séries</h2>
            <p>Explorez notre catalogue complet</p>
            <p id="searchInfo" style="margin-top:var(--space-8);color:var(--text-secondary);"></p>
        </div>

        <!-- Filters -->
        <div class="catalog-filters" id="genreFilters">
            <a href="/movies" class="filter-btn active" data-filter-kind="access" data-filter-value="">Tout</a>
            <a href="/movies?access=free" class="filter-btn" data-filter-kind="access" data-filter-value="free">
                <i class="fas fa-gift"></i> Gratuit
            </a>
            <a href="/movies?access=premium" class="filter-btn" data-filter-kind="access" data-filter-value="premium">
                <i class="fas fa-crown"></i> Premium
            </a>
        </div>

        <!-- Sort & Type -->
        <div style="display:flex;gap:var(--space-16);margin-bottom:32px;flex-wrap:wrap;align-items:center;">
            <div style="display:flex;align-items:center;gap:var(--space-8);">
                <label style="color:var(--text-muted);font-size:var(--font-size-sm);">Type :</label>
                <select id="typeFilter" style="background:var(--bg-card);border:var(--border-width) solid var(--border);color:var(--text-primary);padding:var(--space-8) var(--space-16);border-radius:var(--radius-pill);font-size:var(--font-size-sm);outline:none;">
                    <option value="" selected>Tous</option>
                    <option value="movie">Films</option>
                    <option value="series">Séries</option>
                    <option value="documentary">Documentaires</option>
                </select>
            </div>
            <div style="display:flex;align-items:center;gap:var(--space-8);">
                <label style="color:var(--text-muted);font-size:var(--font-size-sm);">Trier par :</label>
                <select id="sortFilter" style="background:var(--bg-card);border:var(--border-width) solid var(--border);color:var(--text-primary);padding:var(--space-8) var(--space-16);border-radius:var(--radius-pill);font-size:var(--font-size-sm);outline:none;">
                    <option value="newest" selected>Plus récents</option>
                    <option value="rating">Mieux notés</option>
                    <option value="views">Plus vus</option>
                    <option value="title">Titre A-Z</option>
                </select>
            </div>
            <span style="margin-left:auto;color:var(--text-muted);font-size:var(--font-size-sm);" id="moviesCount">0 résultat(s)</span>
        </div>

        <!-- Ad Banner (Free users) -->
        <div class="ad-banner" id="adBanner">
            <span class="ad-label">Publicité</span>
            <p>📢 Profitez de Mega Films sans publicité avec notre abonnement Premium</p>
            <a href="/pricing" class="remove-ads">
                <i class="fas fa-crown"></i> Supprimer les publicités
            </a>
        </div>

        <!-- Loading -->
        <div style="text-align:center;padding:var(--space-80) var(--space-20);" id="moviesLoading">
            <i class="fas fa-spinner fa-spin" style="font-size:var(--font-size-4xl);color:var(--text-muted);margin-bottom:16px;"></i>
            <h3 style="color:var(--text-secondary);">Chargement...</h3>
            <p style="color:var(--text-muted);">Récupération du catalogue.</p>
        </div>

        <!-- Error -->
        <div style="text-align:center;padding:var(--space-80) var(--space-20);display:none;" id="moviesError">
            <i class="fas fa-exclamation-circle" style="font-size:var(--font-size-4xl);color:var(--text-muted);margin-bottom:16px;"></i>
            <h3 style="color:var(--text-secondary);">Erreur de chargement</h3>
            <p style="color:var(--text-muted);" id="moviesErrorMessage">Impossible de charger les films.</p>
            <button type="button" class="btn btn-outline" style="margin-top:16px;" id="moviesRetryBtn">Réessayer</button>
        </div>

        <!-- Movie Grid -->
        <div class="catalog-grid" id="moviesGrid"></div>

        <!-- Empty state -->
        <div style="text-align:center;padding:var(--space-80) var(--space-20);display:none;" id="moviesEmpty">
            <i class="fas fa-film" style="font-size:var(--font-size-4xl);color:var(--text-muted);margin-bottom:16px;"></i>
            <h3 style="color:var(--text-secondary);">Aucun résultat</h3>
            <p style="color:var(--text-muted);">Essayez de modifier vos filtres.</p>
            <a href="/movies" class="btn btn-outline" style="margin-top:16px;">Voir tous les films</a>
        </div>

        <!-- Pagination -->
        <div style="display:none;justify-content:center;gap:var(--space-8);margin-top:48px;" id="moviesPagination"></div>
    </div>
</section>`;

export async function mount(ctx: PageContext): Promise<(() => void) | void> {
  document.title = 'Films & Séries - Mega Films';
  ctx.root.innerHTML = HTML;
  return mountPage(ctx);
}
