/**
 * Musique : cartes de pistes, mini-lecteur, téléchargements (premium)
 * et interactions de la page /music (lignes de pistes, cartes artistes).
 */

import { API_BASE, api, apiUrl, errorMessage } from "./api";
import { byId, escapeHtml, getAppConfig, safeUrl } from "./dom";
import { spaNavigate } from "./nav";
import { showPremiumModal, showToast } from "./ui";
import type { DownloadTrackResponse, PlayTrackResponse, Track } from "./types/api";

/** Piste résumée manipulée par le mini-lecteur (issue des attributs data-*). */
export interface TrackInfo {
  id?: string;
  title?: string;
  artist?: string;
  cover?: string;
}

let isPlaying: boolean = false;
let currentTrack: TrackInfo | null = null;
const audio: HTMLAudioElement = new Audio();

export function hasCurrentTrack(): boolean {
  return currentTrack !== null;
}

/** Bascule lecture/pause (raccourci Espace). Retourne false sans piste. */
export function togglePlayback(): boolean {
  if (!currentTrack) return false;
  isPlaying = !isPlaying;
  const icon: HTMLElement | null = document.querySelector("#miniPlayPause i");
  if (icon) icon.className = isPlaying ? "fas fa-pause" : "fas fa-play";
  return true;
}

export function initMusicCards(): void {
  document.querySelectorAll<HTMLElement>(".music-card").forEach(bindMusicCard);
}

function bindMusicCard(card: HTMLElement): void {
  const play = (): void => {
    const track: TrackInfo = {
      id: card.dataset.trackId,
      title: card.dataset.title,
      artist: card.dataset.artist,
      cover: card.dataset.cover,
    };
    if (track.id) void playTrack(track);
  };
  card.addEventListener("click", (e: MouseEvent) => {
    if (e.target instanceof Element && e.target.closest(".download-btn")) return;
    play();
  });
  card.addEventListener("keydown", (e: KeyboardEvent) => {
    if (e.target !== card) return;
    if (e.key !== "Enter" && e.key !== " ") return;
    e.preventDefault();
    play();
  });
}

export async function playTrack(track: TrackInfo): Promise<void> {
  currentTrack = track;
  isPlaying = true;

  try {
    await api.post<PlayTrackResponse>(`/api/music/tracks/${track.id}/play`);
  } catch {
    /* ignore */
  }

  updateMiniPlayer();
  showToast(`🎵 ${track.title} — ${track.artist}`, "success");
}

export function initMiniPlayer(): void {
  const player: HTMLElement | null = byId("miniPlayer");
  if (!player) return;

  byId("miniPlayerClose")?.addEventListener("click", () => {
    player.style.display = "none";
    isPlaying = false;
    currentTrack = null;
    audio.pause();
  });

  byId("miniPlayPause")?.addEventListener("click", () => {
    togglePlayback();
  });

  const volumeInput: HTMLInputElement | null = byId<HTMLInputElement>("miniVolume");
  volumeInput?.addEventListener("input", () => {
    audio.volume = Number(volumeInput.value) / 100;
  });

  let progress: number = 0;
  setInterval(() => {
    if (isPlaying) {
      progress = (progress + 0.2) % 100;
      const fill: HTMLElement | null = byId("miniProgress");
      if (fill) fill.style.width = progress + "%";
    }
  }, 1000);
}

/** Résout une URL média backend (relative `uploads/...` ou `/api/...`) vers l'origine API. */
function resolveMediaUrl(raw: string): string {
  if (!raw) return "";
  if (raw.startsWith("uploads/")) return `${API_BASE}/static/${raw}`;
  if (raw.startsWith("/")) return apiUrl(raw);
  return raw;
}

function updateMiniPlayer(): void {
  const player: HTMLElement | null = byId("miniPlayer");
  if (!player || !currentTrack) return;

  player.style.display = "flex";
  const img: HTMLImageElement | null = byId<HTMLImageElement>("miniPlayerImg");
  const title: HTMLElement | null = byId("miniPlayerTitle");
  const artist: HTMLElement | null = byId("miniPlayerArtist");
  const btn: HTMLElement | null = document.querySelector("#miniPlayPause i");

  if (img) img.src = currentTrack.cover || "";
  if (title) title.textContent = currentTrack.title ?? "";
  if (artist) artist.textContent = currentTrack.artist ?? "";
  if (btn) btn.className = "fas fa-pause";
}

export function initDownloadButtons(): void {
  document.querySelectorAll<HTMLElement>(".download-btn").forEach(bindDownloadBtn);
}

function bindDownloadBtn(btn: HTMLElement): void {
  btn.addEventListener("click", async (e: MouseEvent) => {
    e.stopPropagation();
    const trackId: string | undefined = btn.dataset.trackId;
    const config = getAppConfig();

    if (!config.isAuthenticated) {
      showToast("Connectez-vous pour télécharger", "warning");
      return;
    }

    if (!config.isPremium) {
      showPremiumModal("téléchargement");
      return;
    }

    try {
      const data: DownloadTrackResponse = await api.get<DownloadTrackResponse>(
        `/api/music/tracks/${trackId}/download`,
      );
      showToast("📥 Téléchargement en cours...", "success");
      const a: HTMLAnchorElement = document.createElement("a");
      a.href = resolveMediaUrl(data.download_url);
      a.download = data.filename;
      a.click();
    } catch (error) {
      showToast(errorMessage(error, "Erreur serveur"), "error");
    }
  });
}

/** Carte piste des recommandations — format historique de app.js. */
export function trackCard(t: Track): string {
  const cover: string = safeUrl(t.cover || `https://picsum.photos/seed/t${encodeURIComponent(t.id)}/400/400`);
  return `
    <div class="music-card" style="min-width:160px;width:160px;" tabindex="0" role="button" aria-label="Écouter ${escapeHtml(t.title)}" data-track-id="${escapeHtml(t.id)}" data-title="${escapeHtml(t.title)}" data-artist="${escapeHtml(t.artist?.name || "")}" data-cover="${escapeHtml(t.cover || "")}">
      <div class="music-cover">
        <img src="${cover}" alt="${escapeHtml(t.title)}" loading="lazy" width="400" height="400" decoding="async">
        <div class="play-overlay"><div class="music-play-btn"><i class="fas fa-play"></i></div></div>
      </div>
      <h3>${escapeHtml(t.title)}</h3>
      <p class="artist">${escapeHtml(t.artist?.name || "Inconnu")}</p>
    </div>
  `;
}

/** Interactions propres à la page /music (script inline historique). */
export function initMusicPage(): void {
  document.querySelectorAll<HTMLElement>(".track-row").forEach((row: HTMLElement) => {
    row.addEventListener("click", () => {
      void playTrack({
        id: row.dataset.trackId,
        title: row.dataset.title,
        artist: row.dataset.artist,
        cover: row.dataset.cover,
      });
    });
    row.addEventListener("mouseover", () => {
      row.style.background = "rgba(108,92,231,0.05)";
    });
    row.addEventListener("mouseout", () => {
      row.style.background = "transparent";
    });
  });

  document.querySelectorAll<HTMLElement>("[data-artist-id]").forEach((el: HTMLElement) => {
    el.addEventListener("click", () => {
      spaNavigate(`/music?artist=${el.dataset.artistId ?? ""}`);
    });
  });
}
