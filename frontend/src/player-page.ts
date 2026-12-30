/**
 * Page `/movie/<slug>` migrée : détail via `GET /api/movies/by-slug/<slug>`
 * (même incrément de vues que la page Flask), avis via
 * `GET /api/movies/<id>/reviews`. Le rendu est terminé avant que
 * `DOMContentLoaded` ne déclenche les liaisons partagées (app.ts) :
 * ainsi le suivi de progression vidéo, les étoiles de notation et le
 * chat lisent les `data-movie-id` définitifs.
 */

import { apiUrl, API_BASE, api, errorMessage } from "./api";
import { byId, escapeHtml, safeUrl } from "./dom";
import { initLiveChatPage } from "./chat";
import { spaReload } from "./nav";
import { initPlayerPage, initVideoQualitySelector } from "./player";
import { bindMovieCards } from "./recommendations";
import { showToast } from "./ui";
import { initVideoControls } from "./video-controls";
import type { PageContext } from "./router";
import { setTextById, setVisibleById } from "./shell";
import type { Episode, Genre, Movie, MovieDetail, Review, UserPrivate } from "./types/api";

interface PlayerDetail extends MovieDetail {
  video_file: string | null;
  episodes: Episode[];
  similar_movies: Movie[];
  in_watchlist: boolean;
}

interface PlayerResponse {
  status: string;
  data: PlayerDetail;
}

interface MovieReviewsResponse {
  status: string;
  data: Review[];
  pagination: {
    total: number;
    pages: number;
    current_page: number;
  };
}

function slugFromPath(path: string): string {
  const parts: string[] = path.split("/").filter(Boolean);
  const raw: string = parts[parts.length - 1] ?? "";
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

function formatCount(value: number | null | undefined): string {
  return String(value ?? 0).replace(/\B(?=(\d{3})+(?!\d))/g, " ");
}

function formatDateFr(iso: string | null): string {
  const match: RegExpMatchArray | null = iso?.match(/^(\d{4})-(\d{2})-(\d{2})/) ?? null;
  return match ? `${match[3]}/${match[2]}/${match[1]}` : "";
}

function posterUrl(raw: string | null, id: number): string {
  const value: string = raw?.trim() ?? "";
  if (!value) return `https://picsum.photos/seed/${id}/400/600`;
  return safeUrl(value.startsWith("uploads/") ? `${API_BASE}/static/${value}` : value);
}

let currentEpisodeId: number | null = null;

function playableEpisodes(movie: PlayerDetail): Episode[] {
  return movie.episodes.filter((episode: Episode) => !!episode.video_file);
}

function nextPlayableEpisode(movie: PlayerDetail): Episode | null {
  const list: Episode[] = playableEpisodes(movie);
  if (list.length === 0) return null;
  if (currentEpisodeId === null) return list[0];
  const idx: number = list.findIndex((episode: Episode) => episode.id === currentEpisodeId);
  return idx >= 0 && idx + 1 < list.length ? list[idx + 1] : null;
}

function episodeLabel(episode: Episode): string {
  return `S${episode.season} E${episode.episode_number} — ${episode.title}`;
}

function markActiveEpisode(): void {
  document.querySelectorAll<HTMLElement>(".episode-row").forEach((row: HTMLElement) => {
    row.classList.toggle(
      "is-active-episode",
      currentEpisodeId !== null && Number(row.dataset.episodeId) === currentEpisodeId,
    );
  });
}

/** Charge une source (film ou épisode) dans le lecteur, avec reprise si demandé. */
function playSource(
  movie: PlayerDetail,
  path: string,
  episodeId: number | null,
  resumeSeconds: number,
  autoplay: boolean,
): void {
  const video: HTMLVideoElement | null = byId<HTMLVideoElement>("videoPlayer");
  const source: HTMLSourceElement | null = byId<HTMLSourceElement>("videoSource");
  if (!video || !source) return;
  currentEpisodeId = episodeId;
  video.dataset.movieId = String(movie.id);
  video.dataset.sourceUrl = path;
  if (resumeSeconds > 0) video.dataset.resumeSeconds = String(resumeSeconds);
  else delete video.dataset.resumeSeconds;
  source.src = apiUrl(path);
  source.removeAttribute("type");
  video.load();
  markActiveEpisode();
  if (autoplay) void video.play().catch(() => undefined);
}

function loadEpisode(movie: PlayerDetail, episode: Episode, autoplay: boolean): void {
  const resume: number =
    episode.id === (movie.resume_episode_id ?? null) ? (movie.resume_position_seconds ?? 0) : 0;
  playSource(movie, `/api/stream/episode/${episode.id}`, episode.id, resume, autoplay);
}

function renderVideoBranch(movie: PlayerDetail, user: UserPrivate | null): void {
  const locked: boolean =
    movie.access_type === "premium" && !(user?.is_premium ?? false);
  const playable: Episode[] = playableEpisodes(movie);
  const hasVideo: boolean = !!movie.video_file || playable.length > 0;

  setVisibleById("premiumLockedBlock", locked);
  setVisibleById("videoBlock", !locked && hasVideo);
  setVisibleById("demoBlock", !locked && !hasVideo);

  if (locked) {
    setTextById("lockedQuality", movie.quality ?? "");
    return;
  }

  if (!hasVideo) {
    setTextById("demoQuality", movie.quality ?? "");
    const badge: HTMLElement | null = byId("demoAccessBadge");
    if (badge) {
      const premium: boolean = movie.access_type === "premium";
      badge.className = `badge ${premium ? "badge-premium" : "badge-free"}`;
      badge.innerHTML = premium ? '<i class="fas fa-crown"></i> Premium' : "Gratuit";
    }
    return;
  }

  const selector: HTMLElement | null = byId("qualitySelector");
  if (selector) {
    const labels: string[] = ["Auto"];
    if (movie.quality === "4K" || movie.quality === "FHD") labels.push("1080p");
    if (movie.quality === "4K") labels.push("4K");
    labels.push("720p", "480p");
    selector.innerHTML = labels
      .map(
        (label: string, i: number) =>
          `<button class="quality-btn${i === 0 ? " active" : ""}" data-quality="${escapeHtml(label)}">${escapeHtml(label)}</button>`,
      )
      .join("");
  }

  // Source initiale : reprise sur l'épisode marqué, sinon le fichier du
  // film, sinon le premier épisode jouable.
  const resumeEpisode: Episode | undefined = playable.find(
    (episode: Episode) => episode.id === (movie.resume_episode_id ?? null),
  );
  if (resumeEpisode) {
    loadEpisode(movie, resumeEpisode, false);
  } else if (movie.video_file) {
    const resume: number = movie.resume_episode_id ? 0 : (movie.resume_position_seconds ?? 0);
    playSource(movie, `/api/stream/video/${movie.id}`, null, resume, false);
  } else if (playable[0]) {
    loadEpisode(movie, playable[0], false);
  }
}

function renderMeta(movie: PlayerDetail): void {
  setTextById("movieTitle", movie.title);
  setVisibleById("movieNewBadge", movie.year === 2024);
  setTextById("metaRating", `${movie.rating ?? ""}/10`);
  setTextById("metaYear", String(movie.year));

  const genresEl: HTMLElement | null = byId("metaGenres");
  if (genresEl) {
    genresEl.innerHTML = "";
    movie.genres.forEach((genre: Genre) => {
      const span: HTMLSpanElement = document.createElement("span");
      span.textContent = genre.name;
      genresEl.appendChild(span);
    });
  }

  setTextById("metaDuration", movie.duration);
  setTextById("metaQuality", movie.quality ?? "");
  setTextById("metaAge", movie.age_rating ?? "");
  setTextById("movieDescription", movie.description || "Aucune description disponible.");

  setVisibleById("detailDirectorBlock", !!movie.director);
  setTextById("detailDirector", movie.director ?? "");

  const actorNames: string[] = movie.actors.map((actor) => actor.name);
  setVisibleById("detailActorsBlock", actorNames.length > 0);
  setTextById("detailActors", actorNames.join(", "));

  const genreNames: string[] = movie.genres.map((genre: Genre) => genre.name);
  setTextById("detailGenre", genreNames.join(", ") || "N/A");
  setTextById("detailLanguage", (movie.language ?? "").toUpperCase());

  setVisibleById("detailSubtitlesBlock", movie.subtitles.length > 0);
  setTextById(
    "detailSubtitles",
    movie.subtitles.map((s: string) => s.toUpperCase()).join(", "),
  );
  setTextById("detailViews", formatCount(movie.views_count));
}

function renderActions(movie: PlayerDetail, user: UserPrivate | null): void {
  const watchlistBtn: HTMLButtonElement | null = byId<HTMLButtonElement>("watchlistBtn");
  if (watchlistBtn) {
    watchlistBtn.dataset.movieId = String(movie.id);
    watchlistBtn.innerHTML = movie.in_watchlist
      ? '<i class="fas fa-check"></i> Dans la liste'
      : '<i class="fas fa-plus"></i> Ma Liste';
  }

  const downloadBtn: HTMLButtonElement | null = byId<HTMLButtonElement>("downloadMovieBtn");
  if (downloadBtn) downloadBtn.dataset.premiumDownload = user?.is_premium ? "true" : "false";

  const shareBtn: HTMLButtonElement | null = byId<HTMLButtonElement>("shareMovieBtn");
  if (shareBtn) shareBtn.dataset.movieTitle = movie.title;

  const chat: HTMLElement | null = byId("liveChat");
  if (chat) chat.dataset.movieId = String(movie.id);

  const reviewForm: HTMLFormElement | null = byId<HTMLFormElement>("reviewForm");
  if (reviewForm) reviewForm.dataset.movieId = String(movie.id);
  setVisibleById("reviewFormBlock", !!user);

  const chatAuth: HTMLElement | null = byId("chatAuthBlock");
  if (chatAuth) chatAuth.style.display = user ? "flex" : "none";
  setVisibleById("chatLoginLink", !user);
}

function episodeRow(episode: Episode): string {
  const thumb: string = episode.thumbnail
    ? `<img src="${safeUrl(episode.thumbnail.startsWith("uploads/") ? `${API_BASE}/static/${episode.thumbnail}` : episode.thumbnail)}" style="width:100px;height:56px;object-fit:cover;border-radius:var(--radius-6);">`
    : "";
  const desc: string = episode.description
    ? `<div style="color:var(--text-muted);font-size:var(--font-size-xs);margin-top:2px;">${escapeHtml(episode.description.slice(0, 80))}...</div>`
    : "";
  const duration: string = episode.duration
    ? `<span style="color:var(--text-muted);font-size:var(--font-size-xs);">${escapeHtml(episode.duration)}min</span>`
    : "";
  return `
            <div class="episode-row" tabindex="0" data-episode-id="${escapeHtml(episode.id)}" style="display:flex;align-items:center;gap:var(--space-16);padding:var(--space-14) var(--space-20);border-bottom:var(--border-width) solid rgba(255,255,255,0.03);cursor:pointer;transition:var(--transition);">
              <div style="width:44px;text-align:center;color:var(--text-muted);font-weight:700;font-size:var(--font-size-xs);">S${escapeHtml(episode.season)}<br>E${escapeHtml(episode.episode_number)}</div>
              ${thumb}
              <div style="flex:1;">
                <div style="font-weight:600;font-size:var(--font-size-md);">${escapeHtml(episode.title)}</div>
                ${desc}
              </div>
              ${duration}
              <i class="fas fa-play-circle" style="color:var(--primary);font-size:var(--font-size-lg);"></i>
            </div>`;
}

function renderEpisodes(movie: PlayerDetail): void {
  const hasEpisodes: boolean = movie.content_type === "series" && movie.episodes.length > 0;
  setVisibleById("episodesSection", hasEpisodes);
  const list: HTMLElement | null = byId("episodesList");
  if (list && hasEpisodes) list.innerHTML = movie.episodes.map(episodeRow).join("");
}

function reviewCard(review: Review): string {
  const initial: string = (review.user?.username.charAt(0) ?? "?").toUpperCase();
  const comment: string = review.comment
    ? `<p style="color:var(--text-secondary);line-height:1.6;font-size:var(--font-size-md);">${escapeHtml(review.comment)}</p>`
    : "";
  return `
            <div style="background:var(--bg-card);border:var(--border-width) solid var(--border);border-radius:var(--radius);padding:var(--space-18);margin-bottom:10px;">
              <div style="display:flex;align-items:center;gap:var(--space-10);margin-bottom:10px;">
                <div style="width:38px;height:38px;border-radius:50%;background:var(--gradient-primary);display:flex;align-items:center;justify-content:center;font-weight:800;color:white;font-size:var(--font-size-md);">
                  ${escapeHtml(initial)}
                </div>
                <div style="flex:1;">
                  <div style="font-weight:700;font-size:var(--font-size-md);">${escapeHtml(review.user?.username ?? "")}</div>
                  <div style="font-size:var(--font-size-2xs);color:var(--text-muted);">${formatDateFr(review.created_at)}</div>
                </div>
                <span style="background:var(--bg-elevated);padding:var(--space-4) var(--space-12);border-radius:var(--radius-pill);font-weight:700;color:var(--warning);font-size:var(--font-size-sm);">
                  <i class="fas fa-star"></i> ${escapeHtml(review.rating)}/10
                </span>
              </div>
              ${comment}
            </div>`;
}

function renderReviews(reviews: Review[], votesCount: number): void {
  setTextById("reviewsCount", `(${votesCount})`);
  const list: HTMLElement | null = byId("reviewsList");
  if (!list) return;
  list.innerHTML =
    reviews.length > 0
      ? reviews.map(reviewCard).join("")
      : '<p style="color:var(--text-muted);text-align:center;padding:var(--space-32);">Aucun avis. Soyez le premier !</p>';
}

function renderRatingStars(): void {
  const container: HTMLElement | null = byId("ratingStars");
  if (!container) return;
  let html = "";
  for (let i = 1; i <= 10; i += 1) {
    html += `<button type="button" class="rating-star" data-rating="${i}"
                        style="background:var(--bg-elevated);border:var(--border-width) solid var(--border);color:var(--text-muted);width:34px;height:34px;border-radius:var(--radius-8);cursor:pointer;font-weight:700;font-size:var(--font-size-sm);transition:var(--transition);">${i}</button>`;
  }
  container.innerHTML = html;
}

function similarCard(movie: Movie): string {
  const premiumBadge: string =
    movie.access_type === "premium"
      ? '<span class="badge badge-premium"><i class="fas fa-crown"></i></span>'
      : '<span class="badge badge-free">Gratuit</span>';
  return `
        <div class="movie-card" data-movie-slug="${escapeHtml(movie.slug)}">
          <div class="movie-poster">
            <img src="${posterUrl(movie.poster, movie.id)}" alt="${escapeHtml(movie.title)}" loading="lazy">
            <div class="overlay"><div class="play-overlay-btn"><i class="fas fa-play"></i></div></div>
            <div class="movie-badges">
              ${premiumBadge}
            </div>
            <div class="movie-quality"><span class="badge badge-hd">${escapeHtml(movie.quality)}</span></div>
          </div>
          <div class="movie-info">
            <h3>${escapeHtml(movie.title)}</h3>
            <div class="movie-meta">
              <span class="rating"><i class="fas fa-star"></i> ${escapeHtml(movie.rating)}</span>
              <span>${escapeHtml(movie.year)}</span>
            </div>
          </div>
        </div>`;
}

function renderSimilar(movies: Movie[]): void {
  setVisibleById("similarSection", movies.length > 0);
  const grid: HTMLElement | null = byId("similarGrid");
  if (grid && movies.length > 0) {
    grid.innerHTML = movies.map(similarCard).join("");
    bindMovieCards(grid);
  }
}

/** Avis approuvés, 20 maximum comme la page Flask (API paginée par 10). */
async function loadReviews(movieId: number, signal?: AbortSignal): Promise<Review[]> {
  const first: MovieReviewsResponse = await api.get<MovieReviewsResponse>(
    `/api/movies/${movieId}/reviews?page=1`,
    signal,
  );
  if (first.pagination.total <= 10) return first.data;
  const second: MovieReviewsResponse = await api.get<MovieReviewsResponse>(
    `/api/movies/${movieId}/reviews?page=2`,
    signal,
  );
  return [...first.data, ...second.data].slice(0, 20);
}

function showPlayerError(error: unknown): void {
  setVisibleById("playerLoading", false);
  setVisibleById("playerContent", false);
  setTextById("playerErrorMessage", errorMessage(error, "Impossible de charger ce film."));
  setVisibleById("playerError", true);
}

export async function mountPage(ctx: PageContext): Promise<(() => void) | void> {
  const currentUser: UserPrivate | null = ctx.user;
  let chatCleanup: (() => void) | undefined;

  byId("playerRetryBtn")?.addEventListener("click", () => {
    spaReload();
  });

  try {
    const slug: string = slugFromPath(ctx.path);
    const response: PlayerResponse = await api.get<PlayerResponse>(
      `/api/movies/by-slug/${encodeURIComponent(slug)}`,
      ctx.signal,
    );
    if (ctx.signal.aborted) return;
    const movie: PlayerDetail = response.data;

    document.title = `${movie.title} - Mega Films`;
    const meta: HTMLMetaElement | null =
      byId<HTMLMetaElement>("pageDescription") ??
      document.querySelector<HTMLMetaElement>('meta[name="description"]');
    if (meta) meta.content = movie.description ? movie.description.slice(0, 160) : movie.title;

    renderVideoBranch(movie, currentUser);
    renderMeta(movie);
    renderActions(movie, currentUser);
    renderEpisodes(movie);
    markActiveEpisode();

    // Clic (ou Entrée/Espace) sur un épisode : chargement dans le lecteur.
    const activateEpisode = (row: HTMLElement): void => {
      const episode: Episode | undefined = movie.episodes.find(
        (x: Episode) => x.id === Number(row.dataset.episodeId),
      );
      if (!episode) return;
      if (!episode.video_file) {
        showToast("Cet épisode n'est pas encore disponible.", "info");
        return;
      }
      loadEpisode(movie, episode, true);
    };
    byId("episodesList")?.addEventListener("click", (e: MouseEvent) => {
      const row: HTMLElement | null = (e.target as HTMLElement).closest<HTMLElement>(".episode-row");
      if (row) activateEpisode(row);
    });
    byId("episodesList")?.addEventListener("keydown", (e: KeyboardEvent) => {
      if (e.key !== "Enter" && e.key !== " ") return;
      const row: HTMLElement | null = (e.target as HTMLElement).closest<HTMLElement>(".episode-row");
      if (!row || e.target !== row) return;
      e.preventDefault();
      activateEpisode(row);
    });

    renderRatingStars();
    renderSimilar(movie.similar_movies);

    // Liaisons propres à la page, une fois les data-* définitifs en place.
    initPlayerPage(ctx.signal);
    initVideoQualitySelector();
    initVideoControls(ctx.signal, {
      getMovieId: (): number => movie.id,
      getEpisodeId: (): number | null => currentEpisodeId,
      getNextEpisodeLabel: (): string | null => {
        const next: Episode | null = nextPlayableEpisode(movie);
        return next ? episodeLabel(next) : null;
      },
      onNextEpisode: (): void => {
        const next: Episode | null = nextPlayableEpisode(movie);
        if (next) loadEpisode(movie, next, true);
      },
      subtitleLanguages: movie.subtitles,
    });
    chatCleanup = initLiveChatPage(ctx.signal);

    try {
      const reviews: Review[] = await loadReviews(movie.id, ctx.signal);
      if (!ctx.signal.aborted) renderReviews(reviews, movie.votes_count ?? reviews.length);
    } catch {
      if (!ctx.signal.aborted) renderReviews([], movie.votes_count ?? 0);
    }

    setVisibleById("playerLoading", false);
    setVisibleById("playerContent", true);
  } catch (error) {
    if (!ctx.signal.aborted) showPlayerError(error);
  }

  return chatCleanup;
}
