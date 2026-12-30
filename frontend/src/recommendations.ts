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
): Promise<void> {
  const container: HTMLElement | null = byId("recommendationsSection");
  if (!container) return;

  try {
    const data: ForYouResponse = await api.get<ForYouResponse>("/api/recommendations/for-you", signal);
    if (signal?.aborted) return;
    renderRecommendations(container, data.data, excludeSlugs);
  } catch {
    container.style.display = "none";
  }
}

function renderRecommendations(
  container: HTMLElement,
  data: ForYouResponse["data"],
  excludeSlugs?: ReadonlySet<string>,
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
      <div class="content-slider">${movies.map(movieCard).join("")}</div>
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
export function movieCard(m: Movie): string {
  const rawPoster: string = m.poster ?? "";
  const poster: string = safeUrl(
    rawPoster.startsWith("uploads/")
      ? `${API_BASE}/static/${rawPoster}`
      : rawPoster || `https://picsum.photos/seed/${encodeURIComponent(m.id)}/400/600`,
  );
  return `
    <div class="movie-card" data-movie-slug="${escapeHtml(m.slug || "")}">
      <div class="movie-poster">
        <img src="${poster}" alt="${escapeHtml(m.title)}" loading="lazy" width="400" height="600" decoding="async">
        <div class="overlay"><div class="play-overlay-btn"><i class="fas fa-play"></i></div></div>
        <div class="movie-badges">
          <span class="badge badge-${m.access_type === "premium" ? "premium" : "free"}">${m.access_type === "premium" ? '<i class="fas fa-crown"></i> Premium' : "Gratuit"}</span>
        </div>
        <div class="movie-quality"><span class="badge badge-hd">${escapeHtml(m.quality)}</span></div>
      </div>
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

/**
 * Lie les cartes films rendues côté serveur (accueil, catalogue, profil,
 * similaires) : `data-movie-slug` remplace l'ancien onclick de navigation.
 */
export function bindMovieCards(scope: ParentNode = document): void {
  scope.querySelectorAll<HTMLElement>("[data-movie-slug]").forEach((card: HTMLElement) => {
    card.addEventListener("click", () => {
      spaNavigate(`/movie/${encodeURIComponent(card.dataset.movieSlug ?? "")}`);
    });
  });
}
