/**
 * Page SPA `player` : markup repris à l'identique de l'ancien
 * `frontend/player.html`, logique dans `../player-page.ts` (chargée paresseusement).
 */

import { mountPage } from "../player-page";
import type { PageContext } from "../router";

const HTML = `<section class="player-page">
  <div class="container">

    <!-- Loading -->
    <div style="text-align:center;padding:var(--space-80) var(--space-20);" id="playerLoading">
        <i class="fas fa-spinner fa-spin" style="font-size:var(--font-size-4xl);color:var(--text-muted);margin-bottom:16px;"></i>
        <h3 style="color:var(--text-secondary);">Chargement...</h3>
        <p style="color:var(--text-muted);">Récupération du film.</p>
    </div>

    <!-- Error -->
    <div style="text-align:center;padding:var(--space-80) var(--space-20);display:none;" id="playerError">
        <i class="fas fa-exclamation-circle" style="font-size:var(--font-size-4xl);color:var(--text-muted);margin-bottom:16px;"></i>
        <h3 style="color:var(--text-secondary);">Erreur de chargement</h3>
        <p style="color:var(--text-muted);" id="playerErrorMessage">Impossible de charger ce film.</p>
        <button type="button" class="btn btn-outline" style="margin-top:16px;" id="playerRetryBtn">Réessayer</button>
        <a href="/movies" class="btn btn-outline" style="margin-top:16px;">Voir tous les films</a>
    </div>

    <div id="playerContent" style="display:none;">
    <!-- VIDEO PLAYER -->
    <div class="video-player-container" id="videoContainer" style="position:relative;">
      <div class="video-player-placeholder" id="premiumLockedBlock" style="display:none;">
        <i class="fas fa-lock" style="color:var(--warning);font-size:var(--font-size-4xl);"></i>
        <p style="color:var(--text-secondary);font-size:var(--font-size-base);font-weight:600;">Contenu Premium</p>
        <p style="color:var(--text-muted);font-size:var(--font-size-sm);">Passez à Premium pour regarder en <span id="lockedQuality"></span></p>
        <a href="/pricing" class="btn btn-primary btn-sm" style="margin-top:12px;">
          <i class="fas fa-crown"></i> Passer Premium
        </a>
      </div>
      <div id="videoBlock" style="display:none;">
        <video id="videoPlayer" data-movie-id="" controls preload="metadata" style="width:100%;height:100%;background:#000;">
          <source id="videoSource" src="" type="video/mp4">
        </video>
        <!-- Quality Selector Overlay -->
        <div class="stream-overlay">
          <div id="qualitySelector" style="display:flex;gap:var(--space-6);"></div>
        </div>
      </div>
      <div class="video-player-placeholder" id="demoBlock" style="display:none;">
        <i class="fas fa-play-circle" id="playVideoBtn" style="font-size:var(--font-size-4xl);cursor:pointer;background:var(--gradient-primary);-webkit-background-clip:text;-webkit-text-fill-color:transparent;"></i>
        <p style="color:var(--text-secondary);">Lecture démo</p>
        <div style="display:flex;gap:var(--space-8);margin-top:8px;">
          <span class="badge badge-hd" id="demoQuality"></span>
          <span class="badge badge-free" id="demoAccessBadge">Gratuit</span>
        </div>
      </div>
    </div>

    <!-- PLAYER INFO + LIVE CHAT (2-column layout on desktop) -->
    <div style="display:grid;grid-template-columns:1fr 340px;gap:var(--space-28);align-items:start;" class="player-grid">

      <!-- LEFT: Movie Info -->
      <div class="player-info">
        <h1>
          <span id="movieTitle"></span>
          <span class="badge badge-new" style="font-size:var(--font-size-2xs);vertical-align:middle;display:none;" id="movieNewBadge">Nouveau</span>
        </h1>

        <div class="movie-meta" style="font-size:var(--font-size-md);gap:var(--space-12);margin-top:10px;flex-wrap:wrap;">
          <span class="rating"><i class="fas fa-star"></i> <span id="metaRating"></span></span>
          <span id="metaYear"></span>
          <span id="metaGenres"></span>
          <span id="metaDuration"></span>
          <span class="badge badge-hd" id="metaQuality"></span>
          <span class="badge" style="background:var(--bg-elevated);border:var(--border-width) solid var(--border);" id="metaAge"></span>
        </div>

        <!-- Actions -->
        <div class="player-actions">
          <button class="btn btn-primary btn-sm" id="watchlistBtn" data-movie-id="">
            <i class="fas fa-plus"></i> Ma Liste
          </button>

          <button class="btn btn-outline btn-sm" id="downloadMovieBtn" data-premium-download="false">
            <i class="fas fa-download"></i> Télécharger
          </button>

          <button class="btn btn-outline btn-sm" id="shareMovieBtn" data-movie-title="">
            <i class="fas fa-share-alt"></i> Partager
          </button>

          <button class="btn btn-outline btn-sm" id="likeBtn">
            <i class="fas fa-thumbs-up"></i> J'aime
          </button>
        </div>

        <!-- Description -->
        <div class="player-description" style="margin-top:24px;">
          <h3 style="margin-bottom:12px;">Synopsis</h3>
          <p id="movieDescription"></p>

          <div style="margin-top:24px;display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:var(--space-16);">
            <div id="detailDirectorBlock" style="display:none;">
              <strong style="color:var(--text-muted);font-size:var(--font-size-xs);display:block;margin-bottom:4px;text-transform:uppercase;letter-spacing:0.5px;">Réalisateur</strong>
              <p style="font-size:var(--font-size-md);" id="detailDirector"></p>
            </div>
            <div id="detailActorsBlock" style="display:none;">
              <strong style="color:var(--text-muted);font-size:var(--font-size-xs);display:block;margin-bottom:4px;text-transform:uppercase;letter-spacing:0.5px;">Acteurs</strong>
              <p style="font-size:var(--font-size-md);" id="detailActors"></p>
            </div>
            <div>
              <strong style="color:var(--text-muted);font-size:var(--font-size-xs);display:block;margin-bottom:4px;text-transform:uppercase;letter-spacing:0.5px;">Genre</strong>
              <p style="font-size:var(--font-size-md);" id="detailGenre">N/A</p>
            </div>
            <div>
              <strong style="color:var(--text-muted);font-size:var(--font-size-xs);display:block;margin-bottom:4px;text-transform:uppercase;letter-spacing:0.5px;">Langue</strong>
              <p style="font-size:var(--font-size-md);" id="detailLanguage"></p>
            </div>
            <div id="detailSubtitlesBlock" style="display:none;">
              <strong style="color:var(--text-muted);font-size:var(--font-size-xs);display:block;margin-bottom:4px;text-transform:uppercase;letter-spacing:0.5px;">Sous-titres</strong>
              <p style="font-size:var(--font-size-md);" id="detailSubtitles"></p>
            </div>
            <div>
              <strong style="color:var(--text-muted);font-size:var(--font-size-xs);display:block;margin-bottom:4px;text-transform:uppercase;letter-spacing:0.5px;">Vues</strong>
              <p style="font-size:var(--font-size-md);" id="detailViews"></p>
            </div>
          </div>
        </div>

        <!-- Episodes (series) -->
        <div style="margin-top:40px;display:none;" id="episodesSection">
          <h3 style="margin-bottom:16px;"><i class="fas fa-list-ol" style="color:var(--primary);margin-right:8px;"></i> Épisodes</h3>
          <div style="background:var(--bg-card);border:var(--border-width) solid var(--border);border-radius:var(--radius-lg);overflow:hidden;" id="episodesList"></div>
        </div>

        <!-- Reviews -->
        <div style="margin-top:40px;" id="reviewsSection">
          <h3 style="margin-bottom:20px;">
            <i class="fas fa-comments" style="color:var(--accent);margin-right:8px;"></i> Avis <span id="reviewsCount">(0)</span>
          </h3>

          <div style="background:var(--bg-card);border:var(--border-width) solid var(--border);border-radius:var(--radius-lg);padding:var(--space-24);margin-bottom:20px;display:none;" id="reviewFormBlock">
            <h4 style="margin-bottom:14px;font-size:var(--font-size-md);">Donner mon avis</h4>
            <form id="reviewForm" data-movie-id="">
              <div style="display:flex;gap:var(--space-6);margin-bottom:14px;flex-wrap:wrap;" id="ratingStars"></div>
              <input type="hidden" id="reviewRating">
              <textarea id="reviewComment" placeholder="Votre commentaire (optionnel)..."
                        style="width:100%;min-height:90px;background:var(--bg-elevated);border:var(--border-width) solid var(--border);border-radius:var(--radius);padding:var(--space-12);color:var(--text-primary);font-size:var(--font-size-md);resize:vertical;outline:none;font-family:var(--font-body);margin-bottom:12px;transition:var(--transition);"
                        ></textarea>
              <button type="submit" class="btn btn-primary btn-sm"><i class="fas fa-paper-plane"></i> Publier</button>
            </form>
          </div>

          <div id="reviewsList"></div>
        </div>
      </div>

      <!-- RIGHT: Live Chat -->
      <div>
        <div class="live-chat" id="liveChat" data-movie-id="">
          <div class="live-chat-header">
            <h4><i class="fas fa-comments" style="color:var(--accent);margin-right:6px;"></i> Chat Live</h4>
            <div style="display:flex;align-items:center;gap:var(--space-12);">
              <span style="font-size:var(--font-size-2xs);color:var(--text-muted);"><i class="fas fa-eye" style="margin-right:4px;"></i><span id="viewerCount">0 spectateurs</span></span>
              <div class="live-indicator"><div class="live-dot"></div> LIVE</div>
            </div>
          </div>
          <div class="live-chat-messages" id="chatMessages">
            <!-- Messages injectés par JS via SSE -->
            <div style="text-align:center;padding:var(--space-32) var(--space-16);color:var(--text-muted);">
              <i class="fas fa-satellite-dish" style="font-size:var(--font-size-xl);margin-bottom:8px;display:block;"></i>
              <p style="font-size:var(--font-size-sm);">Connexion au chat...</p>
            </div>
          </div>
          <div class="live-chat-input">
            <span id="chatAuthBlock" style="display:none;flex:1;">
              <input type="text" id="chatInput" placeholder="Votre message..." maxlength="300">
              <button id="chatSendBtn"><i class="fas fa-paper-plane"></i></button>
            </span>
            <a href="/auth/login" style="flex:1;text-align:center;font-size:var(--font-size-sm);color:var(--primary-light);" id="chatLoginLink">
              <i class="fas fa-sign-in-alt"></i> Connectez-vous pour participer
            </a>
          </div>
        </div>
      </div>
    </div>

    <!-- SIMILAR MOVIES (Recommendations) -->
    <div style="margin-top:60px;display:none;" id="similarSection">
      <div class="section-header-row">
        <div><h2 style="font-size:var(--font-size-xl);"><i class="fas fa-magic" style="color:var(--primary);margin-right:8px;"></i> Films similaires</h2></div>
        <a href="/movies" class="btn btn-outline btn-sm">Voir tout</a>
      </div>
      <div class="content-slider" id="similarGrid"></div>
    </div>
    </div>
  </div>
</section>

<!-- Responsive grid fix -->
<style>
@media (max-width: 900px) {
  .player-grid { grid-template-columns: 1fr !important; }
}
</style>`;

export async function mount(ctx: PageContext): Promise<(() => void) | void> {
  document.title = 'Mega Films';
  ctx.root.innerHTML = HTML;
  return mountPage(ctx);
}
