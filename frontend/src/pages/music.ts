/**
 * Page SPA `music` : markup repris à l'identique de l'ancien
 * `frontend/music.html`, logique dans `../music-page.ts` (chargée paresseusement).
 */

import { mountPage } from "../music-page";
import type { PageContext } from "../router";

const HTML = `<section class="catalog-page">
    <div class="container">
        <div class="section-header" style="text-align:left;">
            <h2><i class="fas fa-headphones" style="color:var(--accent)"></i> Musique</h2>
            <p>Écoutez et téléchargez vos artistes préférés</p>
        </div>

        <!-- Top Artists Horizontal -->
        <div style="margin-bottom:48px;display:none;" id="topArtistsSection">
            <h3 style="margin-bottom:20px;font-size:1.2rem;">
                <i class="fas fa-star" style="color:var(--warning);margin-right:8px;"></i> Artistes Populaires
            </h3>
            <div class="content-slider" style="gap:16px;" id="topArtistsSlider"></div>
        </div>

        <!-- Tabs -->
        <div class="tabs" id="musicTabs">
            <a href="/music?tab=all" class="tab active" data-tab="all">Tout</a>
            <a href="/music?tab=free" class="tab" data-tab="free">Gratuit</a>
            <a href="/music?tab=premium" class="tab" data-tab="premium">Premium</a>
            <a href="/music?tab=trending" class="tab" data-tab="trending">
                <i class="fas fa-fire"></i> Tendances
            </a>
        </div>

        <!-- Ad Banner -->
        <div class="ad-banner" id="adBanner">
            <span class="ad-label">Publicité</span>
            <p>🎵 Écoutez sans publicité et téléchargez en illimité avec Premium</p>
            <a href="/pricing" class="remove-ads">
                <i class="fas fa-crown"></i> Passer Premium
            </a>
        </div>

        <!-- Loading -->
        <div style="text-align:center;padding:80px 20px;" id="musicLoading">
            <i class="fas fa-spinner fa-spin" style="font-size:3rem;color:var(--text-muted);margin-bottom:16px;"></i>
            <h3 style="color:var(--text-secondary);">Chargement...</h3>
            <p style="color:var(--text-muted);">Récupération des pistes.</p>
        </div>

        <!-- Error -->
        <div style="text-align:center;padding:80px 20px;display:none;" id="musicError">
            <i class="fas fa-exclamation-circle" style="font-size:3rem;color:var(--text-muted);margin-bottom:16px;"></i>
            <h3 style="color:var(--text-secondary);">Erreur de chargement</h3>
            <p style="color:var(--text-muted);" id="musicErrorMessage">Impossible de charger les pistes.</p>
            <button type="button" class="btn btn-outline" style="margin-top:16px;" id="musicRetryBtn">Réessayer</button>
        </div>

        <!-- Music Grid -->
        <div class="music-grid" id="musicGrid"></div>

        <!-- Empty state -->
        <div style="text-align:center;padding:80px 20px;display:none;" id="musicEmpty">
            <i class="fas fa-music" style="font-size:3rem;color:var(--text-muted);margin-bottom:16px;"></i>
            <h3 style="color:var(--text-secondary);">Aucune piste trouvée</h3>
            <a href="/music" class="btn btn-outline" style="margin-top:16px;">Voir tout</a>
        </div>

        <!-- Track List Table -->
        <div style="margin-top:60px;display:none;" id="trackListSection">
            <h3 style="margin-bottom:24px;">
                <i class="fas fa-list" style="color:var(--accent);margin-right:8px;"></i> Liste des pistes
            </h3>
            <div style="background:var(--bg-card);border:1px solid var(--border);border-radius:var(--radius-lg);overflow:hidden;">
                <table style="width:100%;border-collapse:collapse;">
                    <thead>
                        <tr style="border-bottom:1px solid var(--border);">
                            <th style="padding:14px 20px;text-align:left;color:var(--text-muted);font-size:0.8rem;font-weight:600;text-transform:uppercase;letter-spacing:0.5px;">#</th>
                            <th style="padding:14px 20px;text-align:left;color:var(--text-muted);font-size:0.8rem;font-weight:600;text-transform:uppercase;letter-spacing:0.5px;">Titre</th>
                            <th style="padding:14px 20px;text-align:left;color:var(--text-muted);font-size:0.8rem;font-weight:600;text-transform:uppercase;letter-spacing:0.5px;">Artiste</th>
                            <th style="padding:14px 20px;text-align:center;color:var(--text-muted);font-size:0.8rem;font-weight:600;text-transform:uppercase;letter-spacing:0.5px;"><i class="fas fa-play"></i></th>
                            <th style="padding:14px 20px;text-align:right;color:var(--text-muted);font-size:0.8rem;font-weight:600;text-transform:uppercase;letter-spacing:0.5px;"><i class="fas fa-clock"></i></th>
                        </tr>
                    </thead>
                    <tbody id="trackListBody"></tbody>
                </table>
            </div>
        </div>

        <!-- Pagination -->
        <div style="display:none;justify-content:center;gap:8px;margin-top:48px;" id="musicPagination"></div>
    </div>
</section>`;

export async function mount(ctx: PageContext): Promise<(() => void) | void> {
  document.title = 'Musique - Gasape films';
  ctx.root.innerHTML = HTML;
  return mountPage(ctx);
}
