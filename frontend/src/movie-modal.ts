/**
 * Fenêtre « Plus d'infos » d'un film/série (`/title/<slug>`).
 *
 * La fenêtre s'ouvre par-dessus la page courante **sans la démonter** :
 * la position de défilement est donc conservée. Le routeur SPA gère
 * l'URL : entrée dans l'historique à l'ouverture, fermeture au retour
 * arrière (popstate) ; Échap / clic sur le fond / bouton fermer font
 * `history.back()` quand la fenêtre a été ouverte en navigation interne,
 * ou `replaceState` vers l'accueil lors d'un accès direct à l'URL.
 *
 * Données : `GET /api/movies/by-slug/<slug>` (détail + épisodes +
 * titres similaires + statut watchlist). Aucune donnée inventée :
 * les sections sans contenu ne sont pas rendues.
 */

import { API_BASE, api } from "./api";
import { escapeHtml, safeUrl } from "./dom";
import { showToast } from "./ui";
import type { Episode, Genre, Movie, MovieDetail } from "./types/api";

interface TitleDetail extends MovieDetail {
  episodes: Episode[];
  similar_movies: Movie[];
  in_watchlist: boolean;
}

interface TitleResponse {
  status: string;
  data: TitleDetail;
}

interface WatchlistToggleResponse {
  in_watchlist?: boolean;
}

const TITLE_RE: RegExp = /^\/title\/([^/]+)$/;

/** Slug de la route modale `/title/<slug>`, ou `null` pour toute autre URL. */
export function matchTitleSlug(pathname: string): string | null {
  const match: RegExpExecArray | null = TITLE_RE.exec(pathname);
  if (!match) return null;
  try {
    return decodeURIComponent(match[1]);
  } catch {
    return match[1];
  }
}

let backdrop: HTMLElement | null = null;
let panel: HTMLElement | null = null;
let content: HTMLElement | null = null;
let closeBtn: HTMLButtonElement | null = null;
let currentSlug: string | null = null;
let canGoBack = false;
let loggedIn = false;
let controller: AbortController | null = null;
let detail: TitleDetail | null = null;
let activeSeason = 0;
let prevTitle = "";
let prevFocus: HTMLElement | null = null;
let prevPaddingRight = "";
let scrollLocked = false;

export function isMovieModalOpen(): boolean {
  return backdrop !== null;
}

export function currentModalSlug(): string | null {
  return currentSlug;
}

// ------------------------------------------------------------------ images

function mediaUrl(raw: string | null | undefined, seed: number, w: number, h: number): string {
  const path: string = (raw ?? "").trim();
  if (path) {
    return safeUrl(path.startsWith("uploads/") ? `${API_BASE}/static/${path}` : path);
  }
  return safeUrl(`https://picsum.photos/seed/${seed}/${w}/${h}`);
}

// ------------------------------------------------------------------ DOM

function ensureDom(): void {
  if (backdrop) return;
  backdrop = document.createElement("div");
  backdrop.className = "title-modal-backdrop";
  backdrop.innerHTML = `
    <div class="title-modal-panel" role="dialog" aria-modal="true" aria-label="Plus d'infos">
      <button type="button" class="title-modal-close" aria-label="Fermer"><i class="fas fa-times"></i></button>
      <div class="title-modal-content"></div>
    </div>`;
  document.body.appendChild(backdrop);
  panel = backdrop.querySelector<HTMLElement>(".title-modal-panel");
  content = backdrop.querySelector<HTMLElement>(".title-modal-content");
  closeBtn = backdrop.querySelector<HTMLButtonElement>(".title-modal-close");
  closeBtn?.addEventListener("click", () => requestClose());
  backdrop.addEventListener("click", (e: MouseEvent) => {
    if (e.target === backdrop) requestClose();
  });
  content?.addEventListener("click", onContentClick);
  document.addEventListener("keydown", onKeydown);
}

function onKeydown(e: KeyboardEvent): void {
  if (e.key === "Escape" && backdrop) {
    e.preventDefault();
    requestClose();
  }
}

/** Verrouille le défilement de la page dessous sans décalage de scrollbar. */
function lockScroll(): void {
  if (scrollLocked) return;
  scrollLocked = true;
  const doc: HTMLElement = document.documentElement;
  const scrollbar: number = window.innerWidth - doc.clientWidth;
  prevPaddingRight = doc.style.paddingRight;
  if (scrollbar > 0) doc.style.paddingRight = `${scrollbar}px`;
  doc.classList.add("modal-open");
}

function unlockScroll(): void {
  if (!scrollLocked) return;
  scrollLocked = false;
  const doc: HTMLElement = document.documentElement;
  doc.classList.remove("modal-open");
  doc.style.paddingRight = prevPaddingRight;
  prevPaddingRight = "";
}

// ------------------------------------------------------------------ ouverture / fermeture

/**
 * Ouvre la fenêtre sur `slug`. Appelé par le routeur :
 * `deepLink: true` pour un accès direct à l'URL (l'accueil est monté
 * dessous), `false` en navigation interne (entrée d'historique déjà poussée).
 */
export function openMovieModal(slug: string, opts: { deepLink: boolean; loggedIn?: boolean }): void {
  const wasOpen: boolean = backdrop !== null;
  ensureDom();
  if (opts.loggedIn !== undefined) loggedIn = opts.loggedIn;
  canGoBack = !opts.deepLink;
  if (!wasOpen) {
    prevTitle = document.title;
    prevFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  }
  const same: boolean = currentSlug === slug && detail !== null;
  currentSlug = slug;
  lockScroll();
  backdrop?.classList.add("is-open");
  if (same) return;
  controller?.abort();
  controller = new AbortController();
  detail = null;
  if (content) content.innerHTML = skeletonHtml();
  if (panel) panel.scrollTop = 0;
  closeBtn?.focus({ preventScroll: true });
  void load(slug, controller.signal);
}

/** Ferme la fenêtre sans toucher à l'historique (le routeur/popstate décide). */
export function closeMovieModal(): void {
  if (!backdrop) return;
  controller?.abort();
  controller = null;
  document.removeEventListener("keydown", onKeydown);
  backdrop.remove();
  backdrop = null;
  panel = null;
  content = null;
  closeBtn = null;
  currentSlug = null;
  detail = null;
  unlockScroll();
  if (prevTitle) document.title = prevTitle;
  prevTitle = "";
  const focusTarget: HTMLElement | null = prevFocus;
  prevFocus = null;
  if (focusTarget && document.contains(focusTarget)) {
    focusTarget.focus({ preventScroll: true });
  }
}

/** Fermeture initiée par l'utilisateur (Échap, fond, bouton fermer). */
function requestClose(): void {
  if (!backdrop) return;
  if (canGoBack && window.history.length > 1) {
    // Le popstate correspondant ferme la fenêtre (routeur) ; si l'entrée
    // précédente est un autre `/title/<slug>`, le contenu est échangé.
    window.history.back();
    return;
  }
  // Accès direct à l'URL : pas d'entrée modale à dépiler, on remplace
  // par l'accueil déjà monté dessous.
  window.history.replaceState(null, "", "/");
  closeMovieModal();
}

// ------------------------------------------------------------------ chargement

async function load(slug: string, signal: AbortSignal): Promise<void> {
  try {
    const response: TitleResponse = await api.get<TitleResponse>(
      `/api/movies/by-slug/${encodeURIComponent(slug)}`,
      signal,
    );
    if (signal.aborted || currentSlug !== slug) return;
    detail = response.data;
    const seasons: number[] = seasonsOf(detail);
    activeSeason = seasons[0] ?? 0;
    document.title = `${detail.title} — Mega Films`;
    renderDetail();
  } catch {
    if (signal.aborted || currentSlug !== slug) return;
    if (content) {
      content.innerHTML = `
        <div class="title-modal-error">
          <i class="fas fa-exclamation-circle"></i>
          <p>Impossible de charger ce titre. Vérifiez votre connexion puis réessayez.</p>
        </div>`;
    }
  }
}

function seasonsOf(d: TitleDetail): number[] {
  return [...new Set(d.episodes.map((e: Episode) => e.season))].sort(
    (a: number, b: number) => a - b,
  );
}

// ------------------------------------------------------------------ rendu

function skeletonHtml(): string {
  return `<div class="title-modal-skeleton" aria-hidden="true">
    <div class="title-skel title-skel-hero"></div>
    <div class="title-skel title-skel-line"></div>
    <div class="title-skel title-skel-line title-skel-short"></div>
    <div class="title-skel title-skel-block"></div>
  </div>`;
}

function contentTypeLabel(type: string | null): string {
  if (type === "series") return "Série";
  if (type === "documentary") return "Documentaire";
  return "Film";
}

function metaHtml(d: TitleDetail): string {
  const parts: string[] = [];
  if (d.rating !== null && d.rating > 0) {
    const votes: string = d.votes_count ? ` (${d.votes_count} avis)` : "";
    parts.push(`<span class="title-meta-rating"><i class="fas fa-star"></i> ${escapeHtml(d.rating)}${escapeHtml(votes)}</span>`);
  }
  parts.push(`<span>${escapeHtml(d.year)}</span>`);
  if (d.duration && d.duration !== "N/A") parts.push(`<span>${escapeHtml(d.duration)}</span>`);
  if (d.quality) parts.push(`<span>${escapeHtml(d.quality)}</span>`);
  if (d.age_rating) parts.push(`<span class="title-meta-age">${escapeHtml(d.age_rating)}</span>`);
  parts.push(`<span>${escapeHtml(contentTypeLabel(d.content_type))}</span>`);
  return parts.join("");
}

function actionsHtml(d: TitleDetail): string {
  const href: string = `/movie/${encodeURIComponent(d.slug)}`;
  const listBtn: string = loggedIn
    ? `<button type="button" class="title-modal-act${d.in_watchlist ? " is-in-list" : ""}" data-modal-watchlist="${escapeHtml(d.id)}" aria-label="${d.in_watchlist ? "Retirer de Ma liste" : "Ajouter à Ma liste"}"><i class="fas ${d.in_watchlist ? "fa-check" : "fa-plus"}"></i><span>Ma liste</span></button>
       <button type="button" class="title-modal-act" data-modal-like="${escapeHtml(d.id)}" aria-label="Recommander ce film" title="J'aime"><i class="fas fa-thumbs-up"></i></button>`
    : "";
  return `<div class="title-modal-actions">
    <a class="btn btn-primary title-modal-play" href="${href}"><i class="fas fa-play"></i> Lecture</a>
    ${listBtn}
  </div>`;
}

function genresHtml(genres: Genre[]): string {
  if (!genres.length) return "";
  const chips: string = genres
    .map(
      (g: Genre) =>
        `<a class="title-chip" href="/movies?genre=${encodeURIComponent(g.slug)}">${escapeHtml(g.name)}</a>`,
    )
    .join("");
  return `<section class="title-modal-section">
    <h3>Genres</h3>
    <div class="title-chips">${chips}</div>
  </section>`;
}

function castHtml(d: TitleDetail): string {
  if (!d.actors.length) return "";
  const people: string = d.actors
    .map((a) => {
      const photo: string = (a.photo ?? "").trim();
      const avatar: string = photo
        ? `<img src="${mediaUrl(a.photo, 1000 + a.id, 100, 100)}" alt="" loading="lazy" width="100" height="100" decoding="async">`
        : `<span class="title-cast-initial">${escapeHtml(a.name.charAt(0).toUpperCase())}</span>`;
      return `<span class="title-cast-person">${avatar}<span>${escapeHtml(a.name)}</span></span>`;
    })
    .join("");
  const director: string = d.director
    ? `<p class="title-director"><span>Réalisateur :</span> ${escapeHtml(d.director)}</p>`
    : "";
  return `${director}<section class="title-modal-section">
    <h3>Acteurs</h3>
    <div class="title-cast">${people}</div>
  </section>`;
}

function episodesHtml(d: TitleDetail): string {
  if (!d.episodes.length) return "";
  const seasons: number[] = seasonsOf(d);
  const tabs: string = seasons
    .map(
      (s: number) =>
        `<button type="button" class="title-season-tab${s === activeSeason ? " is-active" : ""}" data-season="${escapeHtml(s)}">Saison ${escapeHtml(s)}</button>`,
    )
    .join("");
  return `<section class="title-modal-section">
    <h3>Épisodes</h3>
    <div class="title-season-tabs">${tabs}</div>
    <div id="titleEpisodesList">${episodeRowsHtml(d, activeSeason)}</div>
  </section>`;
}

function episodeRowsHtml(d: TitleDetail, season: number): string {
  const href: string = `/movie/${encodeURIComponent(d.slug)}`;
  return d.episodes
    .filter((e: Episode) => e.season === season)
    .map((e: Episode) => {
      const thumb: string = (e.thumbnail ?? "").trim();
      const img: string = thumb
        ? `<img class="title-episode-thumb" src="${mediaUrl(e.thumbnail, 5000 + e.id, 320, 180)}" alt="" loading="lazy" width="320" height="180" decoding="async">`
        : `<span class="title-episode-thumb title-episode-thumb-empty"><i class="fas fa-play"></i></span>`;
      const desc: string = e.description
        ? `<p class="title-episode-desc">${escapeHtml(e.description)}</p>`
        : "";
      const duration: string = e.duration ? `<span class="title-episode-duration">${escapeHtml(e.duration)} min</span>` : "";
      return `<a class="title-episode-row" href="${href}">
        ${img}
        <span class="title-episode-info">
          <span class="title-episode-title">${escapeHtml(e.episode_number)}. ${escapeHtml(e.title)}</span>
          ${desc}
        </span>
        ${duration}
      </a>`;
    })
    .join("");
}

function similarHtml(movies: Movie[]): string {
  if (!movies.length) return "";
  const cards: string = movies
    .map((m: Movie) => {
      const rating: string =
        m.rating !== null && m.rating > 0
          ? ` • <i class="fas fa-star"></i> ${escapeHtml(m.rating)}`
          : "";
      return `<a class="title-similar-card" href="/title/${encodeURIComponent(m.slug)}">
        <img src="${mediaUrl(m.poster, m.id, 400, 600)}" alt="${escapeHtml(m.title)}" loading="lazy" width="400" height="600" decoding="async">
        <span class="title-similar-title">${escapeHtml(m.title)}</span>
        <span class="title-similar-meta">${escapeHtml(m.year)}${rating}</span>
      </a>`;
    })
    .join("");
  return `<section class="title-modal-section">
    <h3>Titres similaires</h3>
    <div class="title-similar-grid">${cards}</div>
  </section>`;
}

function renderDetail(): void {
  if (!content || !detail) return;
  const d: TitleDetail = detail;
  const heroImg: string = mediaUrl(d.backdrop ?? d.poster, d.id, 1280, 720);
  const hero: string = `
    <div class="title-modal-hero">
      <img class="title-modal-hero-img" src="${heroImg}" alt="" fetchpriority="high" decoding="async">
      <div class="title-modal-hero-shade"></div>
      <div class="title-modal-hero-content">
        <div class="title-modal-badges">
          ${d.access_type === "premium" ? '<span class="badge badge-premium"><i class="fas fa-crown"></i> Premium</span>' : '<span class="badge badge-free">Gratuit</span>'}
          ${d.quality ? `<span class="badge badge-hd">${escapeHtml(d.quality)}</span>` : ""}
        </div>
        <h2 class="title-modal-title">${escapeHtml(d.title)}</h2>
        ${d.original_title ? `<p class="title-modal-original">${escapeHtml(d.original_title)}</p>` : ""}
        <div class="title-modal-meta">${metaHtml(d)}</div>
        ${actionsHtml(d)}
      </div>
    </div>`;
  const desc: string = (d.description ?? "").trim();
  const resume: string = desc
    ? `<section class="title-modal-section"><h3>Résumé</h3><p class="title-modal-desc">${escapeHtml(desc)}</p></section>`
    : "";
  content.innerHTML = `
    ${hero}
    <div class="title-modal-body">
      ${resume}
      ${genresHtml(d.genres)}
      ${castHtml(d)}
      ${episodesHtml(d)}
      ${similarHtml(d.similar_movies)}
    </div>`;
  if (panel) panel.scrollTop = 0;
}

// ------------------------------------------------------------------ interactions

function onContentClick(e: MouseEvent): void {
  const t: HTMLElement | null = e.target as HTMLElement | null;
  if (!t || !detail) return;

  const seasonBtn: HTMLElement | null = t.closest<HTMLElement>("[data-season]");
  if (seasonBtn) {
    const season: number = Number(seasonBtn.dataset.season);
    if (Number.isFinite(season) && season !== activeSeason) {
      activeSeason = season;
      content
        ?.querySelectorAll<HTMLElement>(".title-season-tab")
        .forEach((b: HTMLElement) => b.classList.toggle("is-active", Number(b.dataset.season) === season));
      const list: HTMLElement | null | undefined =
        content?.querySelector<HTMLElement>("#titleEpisodesList");
      if (list && detail) list.innerHTML = episodeRowsHtml(detail, season);
    }
    return;
  }

  const wlBtn: HTMLElement | null = t.closest<HTMLElement>("[data-modal-watchlist]");
  if (wlBtn) {
    e.preventDefault();
    void toggleWatchlist(wlBtn);
    return;
  }

  const likeBtn: HTMLElement | null = t.closest<HTMLElement>("[data-modal-like]");
  if (likeBtn) {
    e.preventDefault();
    void quickLike(likeBtn);
  }
}

async function toggleWatchlist(btn: HTMLElement): Promise<void> {
  const id: string | undefined = btn.dataset.modalWatchlist;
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

/** Avis rapide « j'aime » : même endpoint que les cartes de l'accueil. */
async function quickLike(btn: HTMLElement): Promise<void> {
  const id: string | undefined = btn.dataset.modalLike;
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
