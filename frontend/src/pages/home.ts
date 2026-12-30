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
import { bindMovieCards, loadRecommendations, movieCard, top10Card, type MovieCardOptions } from "../recommendations";
import { spaNavigate } from "../nav";
import { heroSkeleton, posterSkeletons, trackSkeletons } from "../skeleton";
import { showToast } from "../ui";
import type { PageContext } from "../router";
import { setTextById, setVisibleById } from "../shell";
import type {
  FeaturedMoviesResponse,
  Genre,
  GenresResponse,
  Movie,
  MovieDetail,
  MoviesListResponse,
  HomeStatsResponse,
  Track,
  TrendingMoviesResponse,
  TrendingTracksResponse,
  UserPrivate,
} from "../types/api";

const HOME_HTML = `<!-- BILLBOARD : film mis en avant (données API réelles) -->
<section class="billboard" id="billboard">
  <div class="billboard-media" id="billboardMedia">${heroSkeleton()}</div>
  <div class="billboard-shade"></div>
  <div class="billboard-content container">
    <div class="billboard-badges" id="billboardBadges"></div>
    <h1 class="billboard-title" id="billboardTitle"></h1>
    <p class="billboard-desc" id="billboardDesc"></p>
    <div class="billboard-actions">
      <a class="btn btn-primary btn-lg billboard-play" id="billboardPlay" href="/movies"><i class="fas fa-play"></i> Lecture</a>
      <a class="btn btn-glass btn-lg billboard-info" id="billboardInfo" href="/movies"><i class="fas fa-info-circle"></i> Plus d'infos</a>
    </div>
  </div>
</section>

<section class="trending rail-section" style="display:none;" id="continueSection">
  <div class="container">
    <div class="section-header-row rail-head">
      <h2><i class="fas fa-history" style="color:var(--primary-light);margin-right:var(--space-8);"></i>Reprendre la lecture</h2>
      <div class="rail-arrows">
        <button type="button" class="rail-arrow" data-rail-target="continueGrid" data-rail-dir="-1" aria-label="Précédent"><i class="fas fa-chevron-left"></i></button>
        <button type="button" class="rail-arrow" data-rail-target="continueGrid" data-rail-dir="1" aria-label="Suivant"><i class="fas fa-chevron-right"></i></button>
      </div>
    </div>
    <div class="content-slider rail-track" id="continueGrid"></div>
  </div>
</section>

<section class="trending rail-section" style="display:none;" id="mylistSection">
  <div class="container">
    <div class="section-header-row rail-head">
      <h2><i class="fas fa-bookmark" style="color:var(--success);margin-right:var(--space-8);"></i>Ma liste</h2>
      <div class="rail-arrows">
        <button type="button" class="rail-arrow" data-rail-target="mylistGrid" data-rail-dir="-1" aria-label="Précédent"><i class="fas fa-chevron-left"></i></button>
        <button type="button" class="rail-arrow" data-rail-target="mylistGrid" data-rail-dir="1" aria-label="Suivant"><i class="fas fa-chevron-right"></i></button>
      </div>
    </div>
    <div class="content-slider rail-track" id="mylistGrid"></div>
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
        <button type="button" class="btn btn-outline btn-sm" id="trendingPrevBtn" data-rail-target="trendingMoviesGrid" data-rail-dir="-1" aria-label="Précédent" style="padding:var(--space-8) var(--space-12);"><i class="fas fa-chevron-left"></i></button>
        <button type="button" class="btn btn-outline btn-sm" id="trendingNextBtn" data-rail-target="trendingMoviesGrid" data-rail-dir="1" aria-label="Suivant" style="padding:var(--space-8) var(--space-12);"><i class="fas fa-chevron-right"></i></button>
        <a href="/movies" class="btn btn-outline btn-sm">Voir tout <i class="fas fa-arrow-right"></i></a>
      </div>
    </div>
    <div class="content-slider rail-track" id="trendingMoviesGrid">${posterSkeletons(6)}</div>
  </div>
</section>

<section class="trending rail-section" style="display:none;" id="top10Section">
  <div class="container">
    <div class="section-header-row rail-head">
      <h2><i class="fas fa-trophy" style="color:var(--warning);margin-right:var(--space-8);"></i>Top 10</h2>
      <div class="rail-arrows">
        <button type="button" class="rail-arrow" data-rail-target="top10Grid" data-rail-dir="-1" aria-label="Précédent"><i class="fas fa-chevron-left"></i></button>
        <button type="button" class="rail-arrow" data-rail-target="top10Grid" data-rail-dir="1" aria-label="Suivant"><i class="fas fa-chevron-right"></i></button>
      </div>
    </div>
    <div class="content-slider rail-track" id="top10Grid"></div>
  </div>
</section>

<!-- AI RECOMMENDATIONS (for logged in users) -->
<section class="trending" style="padding-top:0;display:none;" id="recommendationsSection">
  <!-- Chargé dynamiquement par JS -->
  <div class="container">
    <div class="content-slider rail-track" aria-hidden="true">${posterSkeletons(5)}</div>
  </div>
</section>

<section class="trending rail-section" style="display:none;" id="newestSection">
  <div class="container">
    <div class="section-header-row rail-head">
      <h2><i class="fas fa-bolt" style="color:var(--primary-light);margin-right:var(--space-8);"></i>Nouveautés</h2>
      <div class="rail-arrows">
        <button type="button" class="rail-arrow" data-rail-target="newestGrid" data-rail-dir="-1" aria-label="Précédent"><i class="fas fa-chevron-left"></i></button>
        <button type="button" class="rail-arrow" data-rail-target="newestGrid" data-rail-dir="1" aria-label="Suivant"><i class="fas fa-chevron-right"></i></button>
      </div>
    </div>
    <div class="content-slider rail-track" id="newestGrid"></div>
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
    <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(190px,215px));justify-content:start;gap:var(--space-20);" id="featuredMoviesGrid"></div>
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
    <div class="music-grid" id="trendingTracksGrid">${trackSkeletons(6)}</div>
  </div>
</section>

<!-- CTA -->
<div id="genreRows"></div>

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
      <div class="music-card" tabindex="0" data-track-id="${escapeHtml(track.id)}" data-title="${escapeHtml(track.title)}"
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

async function loadTrendingMovies(
  signal: AbortSignal,
  loggedIn: boolean,
  watchlistPromise: Promise<ReadonlySet<string>>,
): Promise<ReadonlySet<string>> {
  const container: HTMLElement | null = byId("trendingMoviesGrid");
  try {
    const [response, watchlist] = await Promise.all([
      api.get<TrendingMoviesResponse>("/api/movies/trending?limit=12", signal),
      watchlistPromise,
    ]);
    if (container && !signal.aborted) {
      container.innerHTML =
        response.data.length > 0
          ? response.data.map((m: Movie) => movieCard(m, { loggedIn, inWatchlist: watchlist.has(m.slug) })).join("")
          : '<p style="color:var(--text-muted);">Aucun film tendant pour le moment.</p>';
      bindMovieCards(container);
      updateRailArrows(container);
    }
    return new Set(response.data.map((m: { slug: string }) => m.slug));
  } catch (error) {
    sectionError(container, error, signal);
    return new Set<string>();
  }
}

async function loadFeaturedMovies(signal: AbortSignal): Promise<void> {
  const container: HTMLElement | null = byId("featuredMoviesGrid");
  const section: HTMLElement | null = byId("featuredMoviesSection");
  try {
    const response: FeaturedMoviesResponse =
      await api.get<FeaturedMoviesResponse>("/api/movies/featured", signal);
    if (signal.aborted) return;
    const movies = response.data;
    if (movies.length > 0 && !signal.aborted) {
      if (section) section.style.display = "";
      if (container) {
        container.innerHTML = movies.map((m: Movie) => movieCard(m)).join("");
        bindMovieCards(container);
      }
      const first = movies[0];
      if (first) void loadBillboard(first.slug, signal);
    } else if (!signal.aborted) {
      const billboard: HTMLElement | null = byId("billboard");
      if (billboard) billboard.style.display = "none";
    }
  } catch (error) {
    sectionError(container, error, signal);
    const billboard: HTMLElement | null = byId("billboard");
    if (billboard) billboard.style.display = "none";
  }
}

interface BillboardResponse {
  data: MovieDetail;
}

/** Média de la bannière : bande-annonce muette si elle existe, sinon image. */
function trailerMediaHtml(movie: MovieDetail): string {
  const poster: string = safeUrl(movie.backdrop) || safeUrl(movie.poster);
  const trailer: string = (movie.trailer_url ?? "").trim();
  const yt: RegExpMatchArray | null = trailer.match(
    /(?:youtube\.com\/(?:watch\?v=|embed\/)|youtu\.be\/)([\w-]{6,})/,
  );
  if (yt) {
    return `<iframe src="https://www.youtube-nocookie.com/embed/${yt[1]}?autoplay=1&mute=1&controls=0&loop=1&playlist=${yt[1]}&rel=0&playsinline=1" title="${escapeHtml(movie.title)} — bande-annonce" allow="autoplay; encrypted-media" allowfullscreen></iframe>`;
  }
  if (/\.(mp4|webm|mov)(\?|#|$)/i.test(trailer)) {
    const posterAttr: string = poster ? ` poster="${escapeHtml(poster)}"` : "";
    return `<video autoplay muted loop playsinline${posterAttr}><source src="${escapeHtml(safeUrl(trailer))}" type="video/mp4"></video>`;
  }
  return poster ? `<img src="${escapeHtml(poster)}" alt="" fetchpriority="high" decoding="async">` : "";
}

function billboardBadgesHtml(movie: MovieDetail): string {
  const parts: string[] = [];
  parts.push(
    movie.access_type === "premium"
      ? '<span class="badge badge-premium"><i class="fas fa-crown"></i> Premium</span>'
      : '<span class="badge badge-free">Gratuit</span>',
  );
  if (movie.quality) {
    parts.push(`<span class="badge badge-hd">${escapeHtml(movie.quality)}</span>`);
  }
  if (movie.rating && movie.rating > 0) {
    parts.push(`<span class="badge badge-hd"><i class="fas fa-star"></i> ${escapeHtml(movie.rating)}</span>`);
  }
  if (movie.year) {
    parts.push(`<span class="badge badge-hd">${escapeHtml(movie.year)}</span>`);
  }
  return parts.join("");
}

/** Grande bannière du premier film mis en avant (détail API : résumé, fond, bande-annonce). */
async function loadBillboard(slug: string, signal: AbortSignal): Promise<void> {
  const section: HTMLElement | null = byId("billboard");
  const media: HTMLElement | null = byId("billboardMedia");
  if (!section || !media) return;
  try {
    const response: BillboardResponse = await api.get<BillboardResponse>(
      `/api/movies/by-slug/${encodeURIComponent(slug)}`,
      signal,
    );
    if (signal.aborted) return;
    const movie: MovieDetail = response.data;
    media.innerHTML = trailerMediaHtml(movie);
    const titleEl: HTMLElement | null = byId("billboardTitle");
    if (titleEl) titleEl.textContent = movie.title;
    const descEl: HTMLElement | null = byId("billboardDesc");
    if (descEl) {
      const desc: string = (movie.description ?? "").trim();
      descEl.textContent = desc;
      descEl.style.display = desc ? "" : "none";
    }
    const badgesEl: HTMLElement | null = byId("billboardBadges");
    if (badgesEl) badgesEl.innerHTML = billboardBadgesHtml(movie);
    const href: string = `/movie/${encodeURIComponent(movie.slug)}`;
    byId<HTMLAnchorElement>("billboardPlay")?.setAttribute("href", href);
    byId<HTMLAnchorElement>("billboardInfo")?.setAttribute("href", `/title/${encodeURIComponent(movie.slug)}`);
    section.style.display = "";
  } catch {
    /* Bannière masquée : les sections ci-dessous restent fonctionnelles. */
    if (!signal.aborted) section.style.display = "none";
  }
}

interface HistoryEntry {
  progress?: number | null;
  type?: string;
  item?: Movie;
}

interface HistoryResponse {
  data: HistoryEntry[];
}

interface WatchlistEntry {
  type?: string;
  item?: Movie;
}

interface WatchlistResponse {
  data: WatchlistEntry[];
}

interface WatchlistToggleResponse {
  in_watchlist?: boolean;
}

/** Affiche une rangée remplie ; une rangée vide reste masquée. */
function renderRail(sectionId: string, gridId: string, html: string): void {
  if (!html) return;
  const section: HTMLElement | null = byId(sectionId);
  const grid: HTMLElement | null = byId(gridId);
  if (!section || !grid) return;
  grid.innerHTML = html;
  bindMovieCards(grid);
  section.style.display = "";
  updateRailArrows(grid);
}

async function loadWatchlistSlugs(signal: AbortSignal): Promise<ReadonlySet<string>> {
  const slugs = new Set<string>();
  try {
    const response: WatchlistResponse = await api.get<WatchlistResponse>("/api/users/watchlist", signal);
    for (const entry of response.data) {
      if (entry.type === "movie" && entry.item) slugs.add(entry.item.slug);
    }
  } catch {
    /* visiteur ou erreur : aucune carte « dans la liste » */
  }
  return slugs;
}

async function loadContinueWatching(signal: AbortSignal): Promise<void> {
  try {
    const response: HistoryResponse = await api.get<HistoryResponse>("/api/users/history?page=1", signal);
    if (signal.aborted) return;
    const cards: string[] = [];
    for (const entry of response.data) {
      if (entry.type !== "movie" || !entry.item) continue;
      if (entry.progress !== null && entry.progress !== undefined && entry.progress >= 100) continue;
      cards.push(movieCard(entry.item, { loggedIn: true, progress: entry.progress ?? undefined }));
      if (cards.length >= 12) break;
    }
    renderRail("continueSection", "continueGrid", cards.join(""));
  } catch {
    /* rangée masquée */
  }
}

async function loadMyList(signal: AbortSignal): Promise<void> {
  try {
    const response: WatchlistResponse = await api.get<WatchlistResponse>("/api/users/watchlist", signal);
    if (signal.aborted) return;
    const cards: string[] = [];
    for (const entry of response.data) {
      if (entry.type === "movie" && entry.item) {
        cards.push(movieCard(entry.item, { loggedIn: true, inWatchlist: true }));
      }
    }
    renderRail("mylistSection", "mylistGrid", cards.join(""));
  } catch {
    /* rangée masquée */
  }
}

async function loadTop10(
  signal: AbortSignal,
  loggedIn: boolean,
  watchlistPromise: Promise<ReadonlySet<string>>,
): Promise<void> {
  try {
    const [response, watchlist] = await Promise.all([
      api.get<MoviesListResponse>("/api/movies/?sort=views&per_page=10", signal),
      watchlistPromise,
    ]);
    if (signal.aborted) return;
    const html: string = response.data
      .map((m: Movie, i: number) => top10Card(m, i + 1, { loggedIn, inWatchlist: watchlist.has(m.slug) }))
      .join("");
    renderRail("top10Section", "top10Grid", html);
  } catch {
    /* rangée masquée */
  }
}

async function loadNewest(
  signal: AbortSignal,
  loggedIn: boolean,
  watchlistPromise: Promise<ReadonlySet<string>>,
): Promise<void> {
  try {
    const [response, watchlist] = await Promise.all([
      api.get<MoviesListResponse>("/api/movies/?sort=newest&per_page=12", signal),
      watchlistPromise,
    ]);
    if (signal.aborted) return;
    const html: string = response.data
      .map((m: Movie) => movieCard(m, { loggedIn, inWatchlist: watchlist.has(m.slug) }))
      .join("");
    renderRail("newestSection", "newestGrid", html);
  } catch {
    /* rangée masquée */
  }
}

let genreObserver: IntersectionObserver | null = null;

async function loadGenreRow(
  section: HTMLElement,
  loggedIn: boolean,
  watchlist: ReadonlySet<string>,
  signal: AbortSignal,
): Promise<void> {
  const slug: string = section.dataset.genreSlug ?? "";
  const grid: HTMLElement | null = section.querySelector<HTMLElement>(".rail-track");
  if (!grid || !slug) return;
  try {
    const response: MoviesListResponse = await api.get<MoviesListResponse>(
      `/api/movies/?genre=${encodeURIComponent(slug)}&per_page=12&page=1`,
      signal,
    );
    if (signal.aborted) return;
    if (response.data.length === 0) {
      section.remove();
      return;
    }
    grid.innerHTML = response.data
      .map((m: Movie) => movieCard(m, { loggedIn, inWatchlist: watchlist.has(m.slug) }))
      .join("");
    bindMovieCards(grid);
    section.style.visibility = "visible";
    updateRailArrows(grid);
  } catch {
    section.remove();
  }
}

/** Une rangée par genre, chargée à la demande à l'approche du viewport. */
async function loadGenreRows(
  signal: AbortSignal,
  loggedIn: boolean,
  watchlistPromise: Promise<ReadonlySet<string>>,
): Promise<void> {
  const wrap: HTMLElement | null = byId("genreRows");
  if (!wrap) return;
  let genres: Genre[] = [];
  try {
    const response: GenresResponse = await api.get<GenresResponse>("/api/movies/genres", signal);
    genres = response.data;
  } catch {
    return;
  }
  if (signal.aborted || genres.length === 0) return;
  const watchlist: ReadonlySet<string> = await watchlistPromise;
  if (signal.aborted) return;
  genreObserver = new IntersectionObserver(
    (entries: IntersectionObserverEntry[]) => {
      for (const entry of entries) {
        if (entry.isIntersecting) {
          const sec = entry.target as HTMLElement;
          genreObserver?.unobserve(sec);
          void loadGenreRow(sec, loggedIn, watchlist, signal);
        }
      }
    },
    { rootMargin: "600px 0px" },
  );
  for (const genre of genres) {
    const gridId: string = `genre-${genre.slug}-grid`;
    const icon: string = genre.icon || "fa-film";
    const sec = document.createElement("section");
    sec.className = "trending rail-section";
    sec.style.visibility = "hidden";
    sec.dataset.genreSlug = genre.slug;
    sec.innerHTML = `
      <div class="container">
        <div class="section-header-row rail-head">
          <h2><i class="fas ${escapeHtml(icon)}" style="color:var(--primary-light);margin-right:var(--space-8);"></i>${escapeHtml(genre.name)}</h2>
          <div class="rail-arrows">
            <button type="button" class="rail-arrow" data-rail-target="${escapeHtml(gridId)}" data-rail-dir="-1" aria-label="Précédent"><i class="fas fa-chevron-left"></i></button>
            <button type="button" class="rail-arrow" data-rail-target="${escapeHtml(gridId)}" data-rail-dir="1" aria-label="Suivant"><i class="fas fa-chevron-right"></i></button>
          </div>
        </div>
        <div class="content-slider rail-track" id="${escapeHtml(gridId)}"></div>
      </div>`;
    wrap.appendChild(sec);
    genreObserver.observe(sec);
  }
}

/** État grisé des flèches d'une rangée selon sa position de défilement. */
function updateRailArrows(track: HTMLElement): void {
  const id: string = track.id;
  if (!id) return;
  const prev: HTMLButtonElement | null = document.querySelector<HTMLButtonElement>(
    `[data-rail-target="${id}"][data-rail-dir="-1"]`,
  );
  const next: HTMLButtonElement | null = document.querySelector<HTMLButtonElement>(
    `[data-rail-target="${id}"][data-rail-dir="1"]`,
  );
  const max: number = track.scrollWidth - track.clientWidth;
  if (prev) prev.disabled = track.scrollLeft <= 4;
  if (next) next.disabled = max <= 0 || track.scrollLeft >= max - 4;
}

async function toggleWatchlistButton(btn: HTMLElement): Promise<void> {
  const id: string | undefined = btn.dataset.watchlistToggle;
  if (!id) return;
  try {
    const response: WatchlistToggleResponse = await api.post<WatchlistToggleResponse>(
      `/api/movies/${encodeURIComponent(id)}/watchlist`,
      {},
    );
    const inList: boolean = response.in_watchlist === true;
    btn.classList.toggle("is-in-list", inList);
    btn.setAttribute("aria-label", inList ? "Retirer de Ma liste" : "Ajouter à Ma liste");
    const icon: HTMLElement | null = btn.querySelector<HTMLElement>("i");
    if (icon) icon.className = `fas ${inList ? "fa-check" : "fa-plus"}`;
    showToast(inList ? "Ajouté à Ma liste" : "Retiré de Ma liste", "success");
  } catch {
    showToast("Impossible de mettre à jour Ma liste", "error");
  }
}

/** Avis rapide « j'aime » : note 10/10 via l'endpoint d'avis existant. */
async function quickLikeButton(btn: HTMLElement): Promise<void> {
  const id: string | undefined = btn.dataset.likeMovie;
  if (!id) return;
  if (btn.classList.contains("is-liked")) {
    showToast("Merci ! Avis déjà enregistré.", "info");
    return;
  }
  try {
    await api.post(`/api/movies/${encodeURIComponent(id)}/reviews`, { rating: 10, comment: "" });
    btn.classList.add("is-liked");
    showToast("Avis enregistré !", "success");
  } catch {
    showToast("Impossible d'enregistrer l'avis", "error");
  }
}

/**
 * Délégation unique (capture) : flèches de rangées et actions des cartes
 * au survol. La capture intercepte avant le clic de navigation de la
 * carte ; les liens Lecture/Infos naviguent via le routeur SPA.
 */
function initRailDelegation(signal: AbortSignal): void {
  document.addEventListener(
    "click",
    (e: MouseEvent) => {
      const t: HTMLElement | null = e.target as HTMLElement | null;
      if (!t) return;
      const arrow: HTMLElement | null = t.closest<HTMLElement>("[data-rail-dir]");
      if (arrow) {
        const track: HTMLElement | null = byId(arrow.dataset.railTarget ?? "");
        const dir: number = arrow.dataset.railDir === "-1" ? -1 : 1;
        if (track) track.scrollBy({ left: dir * track.clientWidth * 0.85, behavior: "smooth" });
        return;
      }
      const wlBtn: HTMLElement | null = t.closest<HTMLElement>("[data-watchlist-toggle]");
      if (wlBtn) {
        e.preventDefault();
        e.stopPropagation();
        void toggleWatchlistButton(wlBtn);
        return;
      }
      const likeBtn: HTMLElement | null = t.closest<HTMLElement>("[data-like-movie]");
      if (likeBtn) {
        e.preventDefault();
        e.stopPropagation();
        void quickLikeButton(likeBtn);
        return;
      }
      const act: HTMLAnchorElement | null = t.closest<HTMLAnchorElement>(".card-act-play, .card-act-info");
      if (act) {
        e.preventDefault();
        e.stopPropagation();
        spaNavigate(act.getAttribute("href") ?? "/movies");
      }
    },
    { capture: true, signal },
  );
  document.addEventListener(
    "scroll",
    (e: Event) => {
      const t: HTMLElement | null = e.target as HTMLElement | null;
      if (t && t.classList && t.classList.contains("rail-track")) updateRailArrows(t);
    },
    { capture: true, passive: true, signal },
  );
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
}

export async function mount(ctx: PageContext): Promise<(() => void) | void> {
  document.title = "Mega Films - Films & Musique en Streaming";
  ctx.root.innerHTML = HOME_HTML;
  document.body.classList.add("page-home");
  applyCtaState(ctx.user);
  initRailDelegation(ctx.signal);

  // Requêtes indépendantes en parallèle, annulées si départ de la page.
  // « Pour vous » attend la liste des tendances pour ne pas réafficher
  // les mêmes films ; « Sélection » montre sa propre liste telle quelle.
  const loggedIn: boolean = !!ctx.user;
  const watchlistPromise: Promise<ReadonlySet<string>> = ctx.user
    ? loadWatchlistSlugs(ctx.signal)
    : Promise.resolve(new Set<string>());
  const trendingPromise: Promise<ReadonlySet<string>> = loadTrendingMovies(ctx.signal, loggedIn, watchlistPromise);
  void Promise.allSettled([
    loadStats(ctx.signal),
    trendingPromise,
    loadFeaturedMovies(ctx.signal),
    loadTrendingTracks(ctx.signal),
    loadTop10(ctx.signal, loggedIn, watchlistPromise),
    loadNewest(ctx.signal, loggedIn, watchlistPromise),
    loadGenreRows(ctx.signal, loggedIn, watchlistPromise),
  ]);
  if (ctx.user) {
    void loadContinueWatching(ctx.signal);
    void loadMyList(ctx.signal);
    void trendingPromise.then(async (slugs: ReadonlySet<string>) => {
      const watchlist: ReadonlySet<string> = await watchlistPromise;
      await loadRecommendations(ctx.signal, slugs, (m: Movie) => ({
        loggedIn: true,
        inWatchlist: watchlist.has(m.slug),
      }));
    });
  }

  return () => {
    document.body.classList.remove("page-home");
    genreObserver?.disconnect();
    genreObserver = null;
    // Les requêtes en cours sont annulées par le AbortController du
    // routeur ; les écouteurs des cartes partent avec le DOM démonté.
  };
}
