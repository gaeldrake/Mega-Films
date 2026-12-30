/**
 * Page d'accueil (SPA) : même markup que l'ancien index.html.
 * Sections indépendantes chargées en parallèle ; toutes les
 * requêtes sont annulées si l'utilisateur quitte la page
 * (AbortSignal du routeur). Les images sont en lazy-loading avec
 * dimensions réservées (attributs width/height + CSS).
 */

import { API_BASE, api, errorMessage } from "../api";
import { byId, escapeHtml, safeUrl } from "../dom";
import { initDownloadButtons, initMusicCards } from "../music";
import { bindMovieCards, loadRecommendations, movieCard } from "../recommendations";
import type { PageContext } from "../router";
import { setTextById, setVisibleById } from "../shell";
import type {
  FeaturedMoviesResponse,
  HomeStatsResponse,
  Track,
  TrendingMoviesResponse,
  TrendingTracksResponse,
  UserPrivate,
} from "../types/api";

const HOME_HTML = `<!-- HERO -->
<section class="hero">
  <div class="hero-bg"><div class="hero-overlay"></div></div>
  <div class="hero-content">
    <div class="hero-badge"><i class="fas fa-crown"></i> Plateforme #1 de streaming</div>
    <h1>Films, Séries & Musique<br><span class="gradient-text">Sans Limites</span></h1>
    <p>Des milliers de contenus en HD/4K. Gratuit ou Premium, profitez maintenant.</p>
    <div class="hero-buttons">
      <a href="/movies" class="btn btn-primary btn-lg"><i class="fas fa-play"></i> Commencer Gratuitement</a>
      <a href="/pricing" class="btn btn-glass btn-lg"><i class="fas fa-crown"></i> Plans Premium</a>
    </div>
    <div class="hero-stats">
      <div class="stat"><strong id="statsMovies">0+</strong><span>Films & Séries</span></div>
      <div class="stat"><strong id="statsTracks">0+</strong><span>Titres</span></div>
      <div class="stat"><strong id="statsArtists">0+</strong><span>Artistes</span></div>
      <div class="stat"><strong>4K</strong><span>Ultra HD</span></div>
    </div>
  </div>
</section>

<!-- TRENDING MOVIES -->
<section class="trending">
  <div class="container">
    <div class="section-header-row">
      <div>
        <h2><i class="fas fa-fire" style="color:var(--danger);margin-right:8px;"></i> Tendances du Moment</h2>
        <p style="color:var(--text-muted);">Les films les plus regardés cette semaine</p>
      </div>
      <div style="display:flex;gap:var(--space-8);align-items:center;">
        <button type="button" class="btn btn-outline btn-sm" id="trendingPrevBtn" aria-label="Précédent" style="padding:var(--space-8) var(--space-12);"><i class="fas fa-chevron-left"></i></button>
        <button type="button" class="btn btn-outline btn-sm" id="trendingNextBtn" aria-label="Suivant" style="padding:var(--space-8) var(--space-12);"><i class="fas fa-chevron-right"></i></button>
        <a href="/movies" class="btn btn-outline btn-sm">Voir tout <i class="fas fa-arrow-right"></i></a>
      </div>
    </div>
    <div class="content-slider" id="trendingMoviesGrid">
      <p style="color:var(--text-muted);">Chargement...</p>
    </div>
  </div>
</section>

<!-- AI RECOMMENDATIONS (for logged in users) -->
<section class="trending" style="padding-top:0;display:none;" id="recommendationsSection">
  <!-- Chargé dynamiquement par JS -->
  <div class="container">
    <div style="background:var(--bg-card);border:var(--border-width) solid var(--border);border-radius:var(--radius-lg);padding:var(--space-32);text-align:center;opacity:0.5;">
      <i class="fas fa-magic" style="font-size:var(--font-size-xl);color:var(--primary);margin-bottom:8px;display:block;"></i>
      <p style="font-size:var(--font-size-sm);color:var(--text-muted);">Chargement de vos recommandations personnalisées...</p>
    </div>
  </div>
</section>

<!-- FEATURED MOVIES -->
<section class="trending" style="padding-top:0;display:none;" id="featuredMoviesSection">
  <div class="container">
    <div class="section-header-row">
      <div>
        <h2><i class="fas fa-star" style="color:var(--warning);margin-right:8px;"></i> Sélection du Moment</h2>
        <p style="color:var(--text-muted);">Notre sélection premium</p>
      </div>
    </div>
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:var(--space-20);" id="featuredMoviesGrid"></div>
  </div>
</section>

<!-- TRENDING MUSIC -->
<section class="trending music-section" style="padding-top:0;">
  <div class="container">
    <div class="section-header-row">
      <div>
        <h2><i class="fas fa-headphones" style="color:var(--accent);margin-right:8px;"></i> Musique Populaire</h2>
        <p style="color:var(--text-muted);">Les hits du moment</p>
      </div>
      <a href="/music" class="btn btn-outline btn-sm">Voir tout <i class="fas fa-arrow-right"></i></a>
    </div>
    <div class="music-grid" id="trendingTracksGrid">
      <p style="color:var(--text-muted);">Chargement...</p>
    </div>
  </div>
</section>

<!-- CTA -->
<section class="cta">
  <div class="container">
    <div class="cta-content">
      <h2>Prêt à tout regarder ?</h2>
      <p>Créez votre compte gratuit et accédez immédiatement à des milliers de contenus.</p>
      <div class="cta-buttons">
        <a href="/auth/login" class="btn btn-primary btn-lg" id="ctaAnon" style="display:none;"><i class="fas fa-rocket"></i> Commencer Maintenant</a>
        <a href="/pricing" class="btn btn-primary btn-lg" id="ctaFree" style="display:none;"><i class="fas fa-crown"></i> Passer Premium</a>
        <a href="/movies" class="btn btn-primary btn-lg" id="ctaPremium" style="display:none;"><i class="fas fa-play"></i> Explorer le Catalogue</a>
      </div>
    </div>
  </div>
</section>`;

/** Nombre formaté avec des espaces — comme `'{:,}'` du template Jinja. */
function formatCount(value: number | null | undefined): string {
  const n: number = value ?? 0;
  return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, " ");
}

function coverUrl(track: Track): string {
  const fallback: string = `https://picsum.photos/seed/t${track.id}/400/400`;
  const raw: string = track.cover?.trim() ?? "";
  if (!raw) return fallback;
  return safeUrl(raw.startsWith("uploads/") ? `${API_BASE}/static/${raw}` : raw);
}

/** Carte musique de l'accueil — markup de templates/index.html. */
function homeTrackCard(track: Track): string {
  const premium: boolean = track.access_type === "premium";
  const artistName: string = track.artist?.name ?? "Inconnu";
  const premiumBadge: string = premium
    ? '<span class="badge badge-premium" style="font-size:var(--font-size-2xs);padding:var(--space-2) var(--space-7);"><i class="fas fa-crown"></i></span>'
    : "";
  return `
      <div class="music-card" data-track-id="${escapeHtml(track.id)}" data-title="${escapeHtml(track.title)}"
           data-artist="${escapeHtml(artistName)}" data-cover="${escapeHtml(track.cover || "")}">
        <div class="music-cover">
          <img src="${coverUrl(track)}" alt="${escapeHtml(track.title)}" loading="lazy" width="400" height="400" decoding="async">
          <div class="play-overlay"><div class="music-play-btn"><i class="fas fa-play"></i></div></div>
        </div>
        <h3>${escapeHtml(track.title)}</h3>
        <p class="artist">${escapeHtml(artistName)}</p>
        <div class="music-card-actions">
          <span class="duration"><i class="fas fa-clock"></i> ${escapeHtml(track.duration_formatted)}</span>
          <div style="display:flex;gap:var(--space-6);align-items:center;">
            ${premiumBadge}
            <button class="download-btn ${premium ? "locked" : ""}" data-track-id="${escapeHtml(track.id)}">
              <i class="fas fa-${premium ? "lock" : "download"}"></i>
            </button>
          </div>
        </div>
        <div style="margin-top:6px;font-size:var(--font-size-2xs);color:var(--text-muted);">
          <i class="fas fa-play" style="font-size:var(--font-size-2xs);"></i>
          ${formatCount(track.play_count)} écoutes
        </div>
      </div>`;
}

function sectionError(container: HTMLElement | null, error: unknown, signal: AbortSignal): void {
  if (signal.aborted) return;
  if (container) {
    container.innerHTML = `<p style="color:var(--text-muted);">${escapeHtml(
      errorMessage(error, "Impossible de charger ce contenu."),
    )}</p>`;
  }
}

async function loadStats(signal: AbortSignal): Promise<void> {
  try {
    const response: HomeStatsResponse = await api.get<HomeStatsResponse>("/api/home/stats", signal);
    setTextById("statsMovies", `${response.data.movies}+`);
    setTextById("statsTracks", `${response.data.tracks}+`);
    setTextById("statsArtists", `${response.data.artists}+`);
  } catch {
    /* les compteurs restent à 0+ */
  }
}

async function loadTrendingMovies(signal: AbortSignal): Promise<ReadonlySet<string>> {
  const container: HTMLElement | null = byId("trendingMoviesGrid");
  try {
    const response: TrendingMoviesResponse =
      await api.get<TrendingMoviesResponse>("/api/movies/trending?limit=12", signal);
    if (container && !signal.aborted) {
      container.innerHTML =
        response.data.length > 0
          ? response.data.map(movieCard).join("")
          : '<p style="color:var(--text-muted);">Aucun film tendant pour le moment.</p>';
      bindMovieCards(container);
    }
    return new Set(response.data.map((m: { slug: string }) => m.slug));
  } catch (error) {
    sectionError(container, error, signal);
    return new Set<string>();
  }
}

async function loadFeaturedMovies(
  signal: AbortSignal,
  trendingPromise: Promise<ReadonlySet<string>>,
): Promise<void> {
  const container: HTMLElement | null = byId("featuredMoviesGrid");
  const section: HTMLElement | null = byId("featuredMoviesSection");
  try {
    const response: FeaturedMoviesResponse =
      await api.get<FeaturedMoviesResponse>("/api/movies/featured", signal);
    if (signal.aborted) return;
    // Même dédoublonnage que « Pour vous » : pas de film déjà en Tendances.
    const trendingSlugs: ReadonlySet<string> = await trendingPromise;
    const movies = response.data.filter((m) => !trendingSlugs.has(m.slug));
    if (movies.length > 0 && !signal.aborted) {
      if (section) section.style.display = "";
      if (container) {
        container.innerHTML = movies.map(movieCard).join("");
        bindMovieCards(container);
      }
    }
  } catch (error) {
    sectionError(container, error, signal);
  }
}

async function loadTrendingTracks(signal: AbortSignal): Promise<void> {
  const container: HTMLElement | null = byId("trendingTracksGrid");
  try {
    const response: TrendingTracksResponse =
      await api.get<TrendingTracksResponse>("/api/music/tracks/trending?limit=10", signal);
    if (container && !signal.aborted) {
      container.innerHTML =
        response.data.length > 0
          ? response.data.map(homeTrackCard).join("")
          : '<p style="color:var(--text-muted);">Aucune musique pour le moment.</p>';
      initMusicCards();
      initDownloadButtons();
    }
  } catch (error) {
    sectionError(container, error, signal);
  }
}

function applyCtaState(user: UserPrivate | null): void {
  setVisibleById("ctaAnon", !user);
  setVisibleById("ctaFree", !!user && !user.is_premium);
  setVisibleById("ctaPremium", !!user && user.is_premium);
  if (user) {
    const section: HTMLElement | null = byId("recommendationsSection");
    if (section) section.style.display = "";
  }
}

/** Flèches du slider « Tendances » : défilement horizontal, grisées aux extrémités. */
function initTrendingArrows(signal: AbortSignal): void {
  const slider: HTMLElement | null = byId("trendingMoviesGrid");
  const prev: HTMLButtonElement | null = byId<HTMLButtonElement>("trendingPrevBtn");
  const next: HTMLButtonElement | null = byId<HTMLButtonElement>("trendingNextBtn");
  if (!slider || !prev || !next) return;

  const update = (): void => {
    prev.style.opacity = slider.scrollLeft <= 4 ? "0.35" : "";
    next.style.opacity =
      slider.scrollLeft + slider.clientWidth >= slider.scrollWidth - 4 ? "0.35" : "";
  };
  const step = (direction: number): void => {
    slider.scrollBy({ left: direction * slider.clientWidth * 0.8, behavior: "smooth" });
  };

  prev.addEventListener("click", () => step(-1));
  next.addEventListener("click", () => step(1));
  slider.addEventListener("scroll", update, { passive: true });
  update();
}

export async function mount(ctx: PageContext): Promise<(() => void) | void> {
  document.title = "Mega Films - Films & Musique en Streaming";
  ctx.root.innerHTML = HOME_HTML;
  applyCtaState(ctx.user);
  initTrendingArrows(ctx.signal);

  // Requêtes indépendantes en parallèle, annulées si départ de la page.
  // Les sections « Pour vous » et « Sélection » attendent la liste des
  // tendances pour ne pas réafficher les mêmes films (même note/année).
  const trendingPromise: Promise<ReadonlySet<string>> = loadTrendingMovies(ctx.signal);
  void Promise.allSettled([
    loadStats(ctx.signal),
    trendingPromise,
    loadFeaturedMovies(ctx.signal, trendingPromise),
    loadTrendingTracks(ctx.signal),
  ]);
  if (ctx.user) {
    void trendingPromise.then((slugs: ReadonlySet<string>) =>
      loadRecommendations(ctx.signal, slugs),
    );
  }

  return () => {
    // Les requêtes en cours sont annulées par le AbortController du
    // routeur ; les écouteurs des cartes partent avec le DOM démonté.
  };
}
