/**
 * Recommandations personnalisées de la page d'accueil
 * (`GET /api/recommendations/for-you`) et rendu des cartes films/pistes.
 */

import { API_BASE, api } from "./api";
import { byId, escapeHtml, safeUrl } from "./dom";
import { spaNavigate } from "./nav";
import { playTrack, trackCard } from "./music";
import type { ForYouResponse, Movie, RecommendationReason } from "./types/api";

export async function loadRecommendations(
  signal?: AbortSignal,
  excludeSlugs?: ReadonlySet<string>,
  cardOpts?: (m: Movie) => MovieCardOptions | undefined,
): Promise<void> {
  const container: HTMLElement | null = byId("recommendationsSection");
  if (!container) return;

  try {
    const data: ForYouResponse = await api.get<ForYouResponse>("/api/recommendations/for-you", signal);
    if (signal?.aborted) return;
    renderRecommendations(container, data.data, excludeSlugs, cardOpts);
  } catch {
    container.style.display = "none";
  }
}

function renderRecommendations(
  container: HTMLElement,
  data: ForYouResponse["data"],
  excludeSlugs?: ReadonlySet<string>,
  cardOpts?: (m: Movie) => MovieCardOptions | undefined,
): void {
  // Évite de réafficher, juste sous « Tendances », les films déjà là
  // (le repli « pour vous » sans historique renvoie les tendances).
  const movies: Movie[] | undefined = data?.movies?.filter(
    (m: Movie) => !excludeSlugs?.has(m.slug),
  );
  if (!movies?.length && !data?.tracks?.length) {
    // Rien à montrer : section entièrement masquée, titre compris.
    container.style.display = "none";
    return;
  }
  container.style.display = "";

  const reasons: string = (data.reasons || [])
    .map(
      (r: RecommendationReason) =>
        `<span class="recommendation-row"><i class="fas ${escapeHtml(r.icon)}"></i> ${escapeHtml(r.text)}</span>`,
    )
    .join("");

  container.innerHTML = `
    <div class="section-header-row">
      <div>
        <h2 style="display:flex;align-items:center;gap:var(--space-10);">
          <i class="fas fa-magic" style="color:var(--primary);"></i> Pour vous
        </h2>
        <div style="display:flex;gap:var(--space-16);flex-wrap:wrap;margin-top:6px;">${reasons}</div>
      </div>
    </div>
    ${movies?.length ? `
      <h3 style="margin-bottom:16px;font-size:var(--font-size-base);color:var(--text-secondary);">Films recommandés</h3>
      <div class="content-slider rail-track">${movies.map((m: Movie) => movieCard(m, cardOpts?.(m))).join("")}</div>
    ` : ""}
    ${data.tracks?.length ? `
      <h3 style="margin:var(--space-24) 0 var(--space-16);font-size:var(--font-size-base);color:var(--text-secondary);">Musique recommandée</h3>
      <div class="content-slider" style="gap:var(--space-16);">${data.tracks.map(trackCard).join("")}</div>
    ` : ""}
  `;

  // Rebind music cards
  container.querySelectorAll<HTMLElement>(".music-card").forEach((card: HTMLElement) => {
    card.addEventListener("click", () => {
      void playTrack({
        id: card.dataset.trackId,
        title: card.dataset.title,
        artist: card.dataset.artist,
        cover: card.dataset.cover,
      });
    });
  });

  bindMovieCards(container);
}

/** Carte film des recommandations — format historique de app.js. */
export interface MovieCardOptions {
  /** Rangée avec actions au survol : boutons liste/avis seulement si connecté. */
  loggedIn?: boolean;
  /** État « dans Ma liste » pour le bouton bascule. */
  inWatchlist?: boolean;
  /** Progression de visionnage 0-100 (rangée « Reprendre la lecture »). */
  progress?: number;
}

export function movieCard(m: Movie, opts?: MovieCardOptions): string {
  const rawPoster: string = m.poster ?? "";
  const poster: string = safeUrl(
    rawPoster.startsWith("uploads/")
      ? `${API_BASE}/static/${rawPoster}`
      : rawPoster || `https://picsum.photos/seed/${encodeURIComponent(m.id)}/400/600`,
  );
  const href: string = `/movie/${encodeURIComponent(m.slug || "")}`;
  const infoHref: string = `/title/${encodeURIComponent(m.slug || "")}`;
  const actions: string = opts
    ? `
        <div class="card-actions">
          <a class="card-act card-act-play" href="${href}" aria-label="Lecture" title="Lecture"><i class="fas fa-play"></i></a>
          ${opts.loggedIn ? `<button type="button" class="card-act card-act-list${opts.inWatchlist ? " is-in-list" : ""}" data-watchlist-toggle="${escapeHtml(m.id)}" aria-label="${opts.inWatchlist ? "Retirer de Ma liste" : "Ajouter à Ma liste"}" title="Ma liste"><i class="fas ${opts.inWatchlist ? "fa-check" : "fa-plus"}"></i></button>
          <button type="button" class="card-act card-act-like" data-like-movie="${escapeHtml(m.id)}" aria-label="Recommander ce film" title="J'aime"><i class="fas fa-thumbs-up"></i></button>` : ""}
          <a class="card-act card-act-info" href="${infoHref}" aria-label="Plus d'infos" title="Plus d'infos"><i class="fas fa-chevron-down"></i></a>
        </div>`
    : `<div class="overlay"><div class="play-overlay-btn"><i class="fas fa-play"></i></div></div>`;
  const pct: number | null =
    opts?.progress !== undefined && Number.isFinite(opts.progress)
      ? Math.min(100, Math.max(0, Math.round(opts.progress)))
      : null;
  const progressHtml: string =
    pct !== null ? `<div class="card-progress"><span style="width:${pct}%"></span></div>` : "";
  return `
    <div class="movie-card" tabindex="0" data-movie-slug="${escapeHtml(m.slug || "")}" aria-label="${escapeHtml(m.title)}">
      <div class="movie-poster">
        <img src="${poster}" alt="${escapeHtml(m.title)}" loading="lazy" width="400" height="600" decoding="async">
        ${actions}
        <div class="movie-badges">
          <span class="badge badge-${m.access_type === "premium" ? "premium" : "free"}">${m.access_type === "premium" ? '<i class="fas fa-crown"></i> Premium' : "Gratuit"}</span>
        </div>
        <div class="movie-quality"><span class="badge badge-hd">${escapeHtml(m.quality)}</span></div>
      </div>
      ${progressHtml}
      <div class="movie-info">
        <h3>${escapeHtml(m.title)}</h3>
        <div class="movie-meta">
          <span class="rating"><i class="fas fa-star"></i> ${escapeHtml(m.rating)}</span>
          <span>${escapeHtml(m.year)}</span>
        </div>
      </div>
    </div>
  `;
}

/** Carte « Top 10 » : grand numéro contourné avant l'affiche. */
export function top10Card(m: Movie, rank: number, opts?: MovieCardOptions): string {
  return `<div class="top10-card"><span class="top10-rank" aria-hidden="true">${rank}</span>${movieCard(m, opts)}</div>`;
}

/**
 * Lie les cartes films rendues côté serveur (accueil, catalogue, profil,
 * similaires) : `data-movie-slug` remplace l'ancien onclick de navigation.
 */
export function bindMovieCards(scope: ParentNode = document): void {
  scope.querySelectorAll<HTMLElement>("[data-movie-slug]").forEach((card: HTMLElement) => {
    const open = (): void => {
      spaNavigate(`/movie/${encodeURIComponent(card.dataset.movieSlug ?? "")}`);
    };
    card.addEventListener("click", open);
    // Clavier : Entrée/Espace sur la carte elle-même (les contrôles internes
    // — liens et boutons — gardent leur comportement natif).
    card.addEventListener("keydown", (e: KeyboardEvent) => {
      if (e.target !== card) return;
      if (e.key !== "Enter" && e.key !== " ") return;
      e.preventDefault();
      open();
    });
  });
}
