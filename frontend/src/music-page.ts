/**
 * Page `/music` migrée : artistes populaires, onglets, grille de cartes,
 * liste des pistes et pagination — remplis via l'API musique existante.
 * Le verrouillage des téléchargements premium dépend du statut
 * connecté/premium résolu par le shell.
 */

import { API_BASE, api, errorMessage } from "./api";
import { byId, escapeHtml, safeUrl } from "./dom";
import { initDownloadButtons, initMusicCards, initMusicPage } from "./music";
import type { PageContext } from "./router";
import { setTextById, setVisibleById } from "./shell";
import type {
  Artist,
  ArtistsResponse,
  MusicPagination,
  MusicTracksResponse,
  Track,
  UserPrivate,
} from "./types/api";

const TAB_VALUES: readonly string[] = ["all", "free", "premium", "trending"];

interface MusicState {
  tab: string;
  page: number;
}

let state: MusicState = readStateFromUrl();
let currentUser: UserPrivate | null = null;
let loadSequence = 0;
let activeSignal: AbortSignal | undefined;

function readStateFromUrl(): MusicState {
  const params: URLSearchParams = new URLSearchParams(window.location.search);
  const rawTab: string = params.get("tab") ?? "all";
  const rawPage: number = Number.parseInt(params.get("page") ?? "1", 10);
  return {
    tab: TAB_VALUES.includes(rawTab) ? rawTab : "all",
    page: Number.isNaN(rawPage) || rawPage < 1 ? 1 : rawPage,
  };
}

function pushStateToUrl(): void {
  const params: URLSearchParams = new URLSearchParams();
  if (state.page > 1) params.set("page", String(state.page));
  params.set("tab", state.tab);
  window.history.pushState({}, "", `/music?${params.toString()}`);
}

function applyState(partial: Partial<MusicState>): void {
  state = { ...state, ...partial };
  pushStateToUrl();
  syncTabs();
  window.scrollTo(0, 0);
  void loadTracks();
}

function formatCount(value: number | null | undefined): string {
  return String(value ?? 0).replace(/\B(?=(\d{3})+(?!\d))/g, " ");
}

function coverUrl(raw: string | null, seed: string): string {
  const value: string = raw?.trim() ?? "";
  if (!value) return seed;
  return safeUrl(value.startsWith("uploads/") ? `${API_BASE}/static/${value}` : value);
}

function isLocked(track: Track): boolean {
  return track.access_type === "premium" && !(currentUser?.is_premium ?? false);
}

function artistCard(artist: Artist): string {
  const verified: string = artist.verified
    ? '<div style="color:var(--accent);font-size:var(--font-size-2xs);"><i class="fas fa-check-circle"></i> Vérifié</div>'
    : "";
  return `
                <div style="min-width:140px;text-align:center;cursor:pointer;" data-artist-id="${escapeHtml(artist.id)}">
                    <div style="width:100px;height:100px;border-radius:50%;overflow:hidden;margin:0 auto var(--space-12);border:var(--border-width-lg) solid var(--border);transition:var(--transition);">
                        <img src="${coverUrl(artist.photo, `https://picsum.photos/seed/artist${artist.id}/200/200`)}" style="width:100%;height:100%;object-fit:cover;">
                    </div>
                    <div style="font-weight:600;font-size:var(--font-size-md);">${escapeHtml(artist.name)}</div>
                    ${verified}
                    <div style="color:var(--text-muted);font-size:var(--font-size-2xs);">${formatCount(artist.monthly_listeners)} auditeurs</div>
                </div>`;
}

function trackGridCard(track: Track): string {
  const artistName: string = track.artist?.name ?? "Inconnu";
  const locked: boolean = isLocked(track);
  const explicitBadge: string = track.is_explicit
    ? '<span style="font-size:var(--font-size-2xs);background:var(--border);padding:var(--space-2) var(--space-6);border-radius:var(--radius-4);font-weight:700;">E</span>'
    : "";
  const premiumBadge: string =
    track.access_type === "premium"
      ? '<span class="badge badge-premium" style="font-size:var(--font-size-2xs);padding:var(--space-2) var(--space-8);"><i class="fas fa-crown"></i></span>'
      : "";
  return `
            <div class="music-card" data-track-id="${escapeHtml(track.id)}" data-title="${escapeHtml(track.title)}" data-artist="${escapeHtml(artistName)}" data-cover="${escapeHtml(track.cover || "")}">
                <div class="music-cover">
                    <img src="${coverUrl(track.cover, `https://picsum.photos/seed/t${track.id}/400/400`)}" alt="${escapeHtml(track.title)}" loading="lazy">
                    <div class="play-overlay">
                        <div class="music-play-btn"><i class="fas fa-play"></i></div>
                    </div>
                </div>
                <h3>${escapeHtml(track.title)}</h3>
                <p class="artist">${escapeHtml(artistName)}</p>
                <div class="music-card-actions">
                    <span class="duration"><i class="fas fa-clock"></i> ${escapeHtml(track.duration_formatted)}</span>
                    <div style="display:flex;gap:var(--space-8);align-items:center;">
                        ${explicitBadge}
                        ${premiumBadge}
                        <button class="download-btn ${locked ? "locked" : ""}" data-track-id="${escapeHtml(track.id)}" title="${track.access_type === "premium" ? "Premium requis" : "Télécharger"}">
                            <i class="fas fa-${locked ? "lock" : "download"}"></i>
                        </button>
                    </div>
                </div>
                <div style="margin-top:8px;">
                    <div style="display:flex;align-items:center;gap:var(--space-6);font-size:var(--font-size-2xs);color:var(--text-muted);">
                        <i class="fas fa-play" style="font-size:var(--font-size-2xs);"></i>
                        ${formatCount(track.play_count)}
                    </div>
                </div>
            </div>`;
}

function trackListRow(track: Track, index: number): string {
  const artistName: string = track.artist?.name ?? "";
  const explicitBadge: string = track.is_explicit
    ? '<span style="font-size:var(--font-size-2xs);background:var(--border);padding:1px var(--space-4);border-radius:var(--radius-3);margin-left:4px;font-weight:700;">E</span>'
    : "";
  const premiumBadge: string =
    track.access_type === "premium"
      ? '<span class="badge badge-premium" style="font-size:var(--font-size-2xs);padding:1px var(--space-6);"><i class="fas fa-crown"></i></span>'
      : "";
  return `
                        <tr class="track-row" data-track-id="${escapeHtml(track.id)}" data-title="${escapeHtml(track.title)}" data-artist="${escapeHtml(artistName)}" data-cover="${escapeHtml(track.cover || "")}" style="border-bottom:var(--border-width) solid rgba(255,255,255,0.03);cursor:pointer;transition:var(--transition);">
                            <td style="padding:var(--space-12) var(--space-20);color:var(--text-muted);font-size:var(--font-size-md);">${index}</td>
                            <td style="padding:var(--space-12) var(--space-20);">
                                <div style="display:flex;align-items:center;gap:var(--space-12);">
                                    <img src="${coverUrl(track.cover, `https://picsum.photos/seed/t${track.id}/100/100`)}" style="width:40px;height:40px;border-radius:var(--radius-6);object-fit:cover;" loading="lazy">
                                    <div>
                                        <div style="font-weight:600;font-size:var(--font-size-md);">
                                            ${escapeHtml(track.title)}
                                            ${explicitBadge}
                                        </div>
                                        ${premiumBadge}
                                    </div>
                                </div>
                            </td>
                            <td style="padding:var(--space-12) var(--space-20);color:var(--text-secondary);font-size:var(--font-size-md);">${escapeHtml(track.artist?.name ?? "Inconnu")}</td>
                            <td style="padding:var(--space-12) var(--space-20);text-align:center;color:var(--text-muted);font-size:var(--font-size-xs);">${formatCount(track.play_count)}</td>
                            <td style="padding:var(--space-12) var(--space-20);text-align:right;color:var(--text-muted);font-size:var(--font-size-sm);">${escapeHtml(track.duration_formatted)}</td>
                        </tr>`;
}

function pageUrl(page: number): string {
  const params: URLSearchParams = new URLSearchParams();
  params.set("page", String(page));
  params.set("tab", state.tab);
  return `/music?${params.toString()}`;
}

function renderPagination(pagination: MusicPagination): void {
  const container: HTMLElement | null = byId("musicPagination");
  if (!container) return;
  if (pagination.pages <= 1) {
    container.innerHTML = "";
    container.style.display = "none";
    return;
  }

  let html = "";
  if (pagination.has_prev) {
    html += `<a href="${escapeHtml(pageUrl(pagination.current_page - 1))}" class="btn btn-outline btn-sm" data-page="${pagination.current_page - 1}"><i class="fas fa-chevron-left"></i></a>`;
  }
  for (let p = 1; p <= pagination.pages; p += 1) {
    if (p === pagination.current_page) {
      html += `<span class="btn btn-primary btn-sm">${p}</span>`;
    } else if (
      p <= 2 ||
      p >= pagination.pages - 1 ||
      (p >= pagination.current_page - 1 && p <= pagination.current_page + 1)
    ) {
      html += `<a href="${escapeHtml(pageUrl(p))}" class="btn btn-outline btn-sm" data-page="${p}">${p}</a>`;
    } else if (p === 3) {
      html += `<span style="color:var(--text-muted);padding:var(--space-8);">...</span>`;
    }
  }
  if (pagination.has_next) {
    html += `<a href="${escapeHtml(pageUrl(pagination.current_page + 1))}" class="btn btn-outline btn-sm" data-page="${pagination.current_page + 1}"><i class="fas fa-chevron-right"></i></a>`;
  }

  container.innerHTML = html;
  container.style.display = "flex";
}

function syncTabs(): void {
  document.querySelectorAll<HTMLElement>("#musicTabs .tab").forEach((el: HTMLElement) => {
    el.classList.toggle("active", el.dataset.tab === state.tab);
  });
}

function showStateBlock(id: string | null): void {
  setVisibleById("musicLoading", id === "musicLoading");
  setVisibleById("musicError", id === "musicError");
  setVisibleById("musicEmpty", id === "musicEmpty");
}

async function loadTopArtists(): Promise<void> {
  try {
    const response: ArtistsResponse = await api.get<ArtistsResponse>("/api/music/artists", activeSignal);
    const top: Artist[] = response.data.slice(0, 10);
    const slider: HTMLElement | null = byId("topArtistsSlider");
    if (slider && top.length > 0) {
      slider.innerHTML = top.map(artistCard).join("");
      setVisibleById("topArtistsSection", true);
    }
  } catch {
    /* section simplement masquée */
  }
}

async function loadTracks(): Promise<void> {
  const sequence: number = ++loadSequence;
  const grid: HTMLElement | null = byId("musicGrid");
  const listBody: HTMLElement | null = byId("trackListBody");
  const paginationEl: HTMLElement | null = byId("musicPagination");

  showStateBlock("musicLoading");
  setVisibleById("trackListSection", false);

  try {
    const params: URLSearchParams = new URLSearchParams();
    params.set("page", String(state.page));
    params.set("per_page", "24");
    if (state.tab === "free" || state.tab === "premium") params.set("access", state.tab);
    if (state.tab === "trending") params.set("trending", "true");

    const response: MusicTracksResponse =
      await api.get<MusicTracksResponse>(`/api/music/tracks?${params.toString()}`, activeSignal);
    if (sequence !== loadSequence) return;

    if (grid) grid.innerHTML = response.data.map(trackGridCard).join("");
    if (listBody) {
      listBody.innerHTML = response.data.map((track: Track, i: number) => trackListRow(track, i + 1)).join("");
    }
    setVisibleById("trackListSection", response.data.length > 0);
    renderPagination(response.pagination);
    showStateBlock(response.data.length === 0 ? "musicEmpty" : null);

    // Lier les cartes/lignes fraîchement rendues.
    initMusicCards();
    initMusicPage();
    initDownloadButtons();
  } catch (error) {
    if (sequence !== loadSequence) return;
    if (grid) grid.innerHTML = "";
    if (listBody) listBody.innerHTML = "";
    if (paginationEl) {
      paginationEl.innerHTML = "";
      paginationEl.style.display = "none";
    }
    setTextById("musicErrorMessage", errorMessage(error, "Impossible de charger les pistes."));
    showStateBlock("musicError");
  }
}

function bindControls(): void {
  byId("musicTabs")?.addEventListener("click", (event: MouseEvent) => {
    const target: Element | null = event.target instanceof Element ? event.target : null;
    const anchor: HTMLAnchorElement | null = target?.closest<HTMLAnchorElement>("a[data-tab]") ?? null;
    if (!anchor) return;
    event.preventDefault();
    const tab: string = anchor.dataset.tab ?? "all";
    applyState({ tab: TAB_VALUES.includes(tab) ? tab : "all", page: 1 });
  });

  byId("musicPagination")?.addEventListener("click", (event: MouseEvent) => {
    const target: Element | null = event.target instanceof Element ? event.target : null;
    const anchor: HTMLAnchorElement | null = target?.closest<HTMLAnchorElement>("a[data-page]") ?? null;
    if (!anchor) return;
    event.preventDefault();
    const page: number = Number.parseInt(anchor.dataset.page ?? "1", 10);
    applyState({ page: Number.isNaN(page) || page < 1 ? 1 : page });
  });

  byId("musicRetryBtn")?.addEventListener("click", () => {
    void loadTracks();
  });

  // Pas d'écouteur popstate propre : le routeur SPA remonte la page
  // à chaque changement d'URL (précédent/suivant), l'état est relu alors.
}

export async function mountPage(ctx: PageContext): Promise<void> {
  activeSignal = ctx.signal;
  currentUser = ctx.user;
  state = readStateFromUrl();
  bindControls();
  syncTabs();
  void loadTopArtists();
  void loadTracks();
}
