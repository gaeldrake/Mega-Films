/**
 * Page d'accueil migrée : hero (compteurs), tendances films, sélection,
 * musique populaire et CTA — remplis via les API publiques existantes.
 * Chaque section charge indépendamment : l'échec de l'une n'empêche pas
 * les autres de s'afficher.
 */

import { API_BASE, api, errorMessage } from "./api";
import { byId, escapeHtml, safeUrl } from "./dom";
import { initMusicCards } from "./music";
import { bindMovieCards, movieCard } from "./recommendations";
import { loadPublicShell, setTextById, setVisibleById } from "./shell";
import type {
  FeaturedMoviesResponse,
  HomeStatsResponse,
  Track,
  TrendingMoviesResponse,
  TrendingTracksResponse,
  UserPrivate,
} from "./types/api";
import "./navbar";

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
    ? '<span class="badge badge-premium" style="font-size:0.58rem;padding:2px 7px;"><i class="fas fa-crown"></i></span>'
    : "";
  return `
      <div class="music-card" data-track-id="${escapeHtml(track.id)}" data-title="${escapeHtml(track.title)}"
           data-artist="${escapeHtml(artistName)}" data-cover="${escapeHtml(track.cover || "")}">
        <div class="music-cover">
          <img src="${coverUrl(track)}" alt="${escapeHtml(track.title)}" loading="lazy">
          <div class="play-overlay"><div class="music-play-btn"><i class="fas fa-play"></i></div></div>
        </div>
        <h3>${escapeHtml(track.title)}</h3>
        <p class="artist">${escapeHtml(artistName)}</p>
        <div class="music-card-actions">
          <span class="duration"><i class="fas fa-clock"></i> ${escapeHtml(track.duration_formatted)}</span>
          <div style="display:flex;gap:6px;align-items:center;">
            ${premiumBadge}
            <button class="download-btn ${premium ? "locked" : ""}" data-track-id="${escapeHtml(track.id)}">
              <i class="fas fa-${premium ? "lock" : "download"}"></i>
            </button>
          </div>
        </div>
        <div style="margin-top:6px;font-size:0.72rem;color:var(--text-muted);">
          <i class="fas fa-play" style="font-size:0.58rem;"></i>
          ${formatCount(track.play_count)} écoutes
        </div>
      </div>`;
}

function sectionError(container: HTMLElement | null, error: unknown): void {
  if (container) {
    container.innerHTML = `<p style="color:var(--text-muted);">${escapeHtml(
      errorMessage(error, "Impossible de charger ce contenu."),
    )}</p>`;
  }
}

async function loadStats(): Promise<void> {
  try {
    const response: HomeStatsResponse = await api.get<HomeStatsResponse>("/api/home/stats");
    setTextById("statsMovies", `${response.data.movies}+`);
    setTextById("statsTracks", `${response.data.tracks}+`);
    setTextById("statsArtists", `${response.data.artists}+`);
  } catch {
    /* les compteurs restent à 0+ */
  }
}

async function loadTrendingMovies(): Promise<void> {
  const container: HTMLElement | null = byId("trendingMoviesGrid");
  try {
    const response: TrendingMoviesResponse =
      await api.get<TrendingMoviesResponse>("/api/movies/trending?limit=12");
    if (container) {
      container.innerHTML =
        response.data.length > 0
          ? response.data.map(movieCard).join("")
          : '<p style="color:var(--text-muted);">Aucun film tendant pour le moment.</p>';
      bindMovieCards(container);
    }
  } catch (error) {
    sectionError(container, error);
  }
}

async function loadFeaturedMovies(): Promise<void> {
  const container: HTMLElement | null = byId("featuredMoviesGrid");
  const section: HTMLElement | null = byId("featuredMoviesSection");
  try {
    const response: FeaturedMoviesResponse =
      await api.get<FeaturedMoviesResponse>("/api/movies/featured");
    if (response.data.length > 0) {
      if (section) section.style.display = "";
      if (container) {
        container.innerHTML = response.data.map(movieCard).join("");
        bindMovieCards(container);
      }
    }
  } catch (error) {
    sectionError(container, error);
  }
}

async function loadTrendingTracks(): Promise<void> {
  const container: HTMLElement | null = byId("trendingTracksGrid");
  try {
    const response: TrendingTracksResponse =
      await api.get<TrendingTracksResponse>("/api/music/tracks/trending?limit=10");
    if (container) {
      container.innerHTML =
        response.data.length > 0
          ? response.data.map(homeTrackCard).join("")
          : '<p style="color:var(--text-muted);">Aucune musique pour le moment.</p>';
      initMusicCards();
    }
  } catch (error) {
    sectionError(container, error);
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

const currentUser: UserPrivate | null = await loadPublicShell();
await import("./app");
applyCtaState(currentUser);
void loadStats();
void loadTrendingMovies();
void loadFeaturedMovies();
void loadTrendingTracks();
