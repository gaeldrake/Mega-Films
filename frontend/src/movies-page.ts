/**
 * Page catalogue `/movies` migrée en frontend statique (Vite multi-pages).
 *
 * Le HTML (`frontend/movies.html`) reprend à l'identique le markup rendu
 * par `templates/movies.html` + `templates/base.html` (mêmes balises,
 * classes, textes et CSS via `/static`) ; ce module remplace la syntaxe
 * Jinja par des appels API :
 * - `GET /api/csrf`        → jeton CSRF + nom/année de l'application
 * - `GET /auth/api/me`    → état connecté/premium (navbar, bannière)
 * - `GET /api/movies/`    → grille, compteur, pagination (mêmes paramètres
 *                           que l'URL historique : page/genre/access/type/sort)
 * - `GET /api/movies/genres` → boutons de filtres par genre
 *
 * États gérés : chargement (spinner), erreur (message serveur + Réessayer)
 * et liste vide (« Aucun résultat », comme le template Jinja).
 *
 * Le template Jinja et la route Flask `/movies` restent en place tant que
 * cette migration n'est pas validée.
 */

import { API_BASE, api, errorMessage } from "./api";
import { byId, escapeHtml, safeUrl } from "./dom";
import { bindMovieCards } from "./recommendations";
import type { PageContext } from "./router";
import { setTextById, setVisibleById } from "./shell";
import type {
  Genre,
  GenresResponse,
  Movie,
  MoviesListResponse,
  MoviesPagination,
} from "./types/api";

const PER_PAGE = 20;
const SORT_VALUES: readonly string[] = ["newest", "rating", "views", "title"];

interface CatalogState {
  page: number;
  genre: string;
  access: string;
  type: string;
  sort: string;
  search: string;
}

let state: CatalogState = readStateFromUrl();
let cachedGenres: Genre[] | null = null;
let loadSequence = 0;
let activeSignal: AbortSignal | undefined;

// ------------------------------------------------------------------ URL / état

function readStateFromUrl(): CatalogState {
  const params: URLSearchParams = new URLSearchParams(window.location.search);
  const rawPage: number = Number.parseInt(params.get("page") ?? "1", 10);
  const rawSort: string = params.get("sort") ?? "newest";
  return {
    page: Number.isNaN(rawPage) || rawPage < 1 ? 1 : rawPage,
    genre: params.get("genre") ?? "",
    access: params.get("access") ?? "",
    type: params.get("type") ?? "",
    sort: SORT_VALUES.includes(rawSort) ? rawSort : "newest",
    search: params.get("search") ?? "",
  };
}

/** Paramètres pour les liens générés (pagination) — forme de l'URL historique. */
function linkParams(page: number): URLSearchParams {
  const params: URLSearchParams = new URLSearchParams();
  params.set("page", String(page));
  if (state.genre) params.set("genre", state.genre);
  if (state.access) params.set("access", state.access);
  if (state.search) params.set("search", state.search);
  params.set("sort", state.sort);
  if (state.type) params.set("type", state.type);
  return params;
}

function pageUrl(page: number): string {
  return `/movies?${linkParams(page).toString()}`;
}

function pushStateToUrl(): void {
  const params: URLSearchParams = new URLSearchParams();
  if (state.page > 1) params.set("page", String(state.page));
  if (state.genre) params.set("genre", state.genre);
  if (state.access) params.set("access", state.access);
  if (state.sort !== "newest") params.set("sort", state.sort);
  if (state.type) params.set("type", state.type);
  if (state.search) params.set("search", state.search);
  const query: string = params.toString();
  window.history.pushState({}, "", query ? `/movies?${query}` : "/movies");
}

function applyState(partial: Partial<CatalogState>): void {
  state = { ...state, ...partial };
  pushStateToUrl();
  syncControlsFromState();
  window.scrollTo(0, 0);
  void loadCatalog();
}

// ------------------------------------------------------------- configuration

// ------------------------------------------------------------------ rendu

function posterUrl(movie: Movie): string {
  const raw: string = movie.poster?.trim() ?? "";
  if (raw) {
    // Jinja rendait `movie.poster` tel quel ; les chemins d'upload stockés
    // (« uploads/… ») sont servis par Flask sous /static en mode séparé.
    const path: string = raw.startsWith("uploads/") ? `${API_BASE}/static/${raw}` : raw;
    return safeUrl(path);
  }
  return `https://picsum.photos/seed/${movie.id}/400/600`;
}

/** Carte catalogue — markup repris de templates/movies.html. */
function catalogCard(movie: Movie): string {
  const premiumBadge: string =
    movie.access_type === "premium"
      ? '<span class="badge badge-premium"><i class="fas fa-crown"></i> Premium</span>'
      : '<span class="badge badge-free">Gratuit</span>';
  const trendingBadge: string = movie.is_trending
    ? '<span class="badge badge-new"><i class="fas fa-fire"></i> Tendance</span>'
    : "";
  const firstGenre: Genre | undefined = movie.genres[0];
  const genreSpan: string = firstGenre
    ? `<span>${escapeHtml(firstGenre.name)}</span>`
    : "";

  return `
            <div class="movie-card" data-movie-slug="${escapeHtml(movie.slug)}">
                <div class="movie-poster">
                    <img src="${posterUrl(movie)}" alt="${escapeHtml(movie.title)}" loading="lazy">
                    <div class="overlay">
                        <div class="play-overlay-btn"><i class="fas fa-play"></i></div>
                    </div>
                    <div class="movie-badges">
                        ${premiumBadge}
                        ${trendingBadge}
                    </div>
                    <div class="movie-quality"><span class="badge badge-hd">${escapeHtml(movie.quality)}</span></div>
                </div>
                <div class="movie-info">
                    <h3>${escapeHtml(movie.title)}</h3>
                    <div class="movie-meta">
                        <span class="rating"><i class="fas fa-star"></i> ${escapeHtml(movie.rating)}</span>
                        <span>${escapeHtml(movie.year)}</span>
                        ${genreSpan}
                    </div>
                </div>
            </div>`;
}

function renderGenres(genres: Genre[]): void {
  const container: HTMLElement | null = byId("genreFilters");
  if (!container) return;

  container.querySelectorAll('[data-filter-kind="genre"]').forEach((el: Element) => el.remove());

  genres.forEach((genre: Genre) => {
    const anchor: HTMLAnchorElement = document.createElement("a");
    anchor.href = `/movies?genre=${encodeURIComponent(genre.slug)}`;
    anchor.className = "filter-btn";
    anchor.dataset.filterKind = "genre";
    anchor.dataset.filterValue = genre.slug;
    anchor.textContent = genre.name;
    container.appendChild(anchor);
  });
}

function syncControlsFromState(): void {
  const typeFilter: HTMLSelectElement | null = byId<HTMLSelectElement>("typeFilter");
  if (typeFilter) typeFilter.value = state.type;
  const sortFilter: HTMLSelectElement | null = byId<HTMLSelectElement>("sortFilter");
  if (sortFilter) sortFilter.value = state.sort;

  const container: HTMLElement | null = byId("genreFilters");
  container?.querySelectorAll<HTMLElement>("[data-filter-kind]").forEach((el: HTMLElement) => {
    const kind: string | undefined = el.dataset.filterKind;
    const value: string = el.dataset.filterValue ?? "";
    let active = false;
    if (kind === "access") {
      active = value === "" ? state.access === "" && state.genre === "" : state.access === value;
    } else if (kind === "genre") {
      active = state.genre === value;
    }
    el.classList.toggle("active", active);
  });
}

function showOnlyBlocks(visibleId: string | null): void {
  setVisibleById("moviesLoading", visibleId === "moviesLoading");
  setVisibleById("moviesError", visibleId === "moviesError");
  setVisibleById("moviesEmpty", visibleId === "moviesEmpty");
}

function renderPagination(pagination: MoviesPagination): void {
  const container: HTMLElement | null = byId("moviesPagination");
  if (!container) return;

  if (pagination.pages <= 1) {
    container.innerHTML = "";
    container.style.display = "none";
    return;
  }

  let html = "";
  if (pagination.has_prev) {
    html += `<a href="${escapeHtml(pageUrl(pagination.current_page - 1))}" class="btn btn-outline btn-sm" data-page="${pagination.current_page - 1}">
                <i class="fas fa-chevron-left"></i> Précédent
            </a>`;
  }

  for (let p = 1; p <= pagination.pages; p += 1) {
    if (p === pagination.current_page) {
      html += `<span class="btn btn-primary btn-sm" style="cursor:default;">${p}</span>`;
    } else if (
      p <= 3 ||
      p >= pagination.pages - 2 ||
      (p >= pagination.current_page - 1 && p <= pagination.current_page + 1)
    ) {
      html += `<a href="${escapeHtml(pageUrl(p))}" class="btn btn-outline btn-sm" data-page="${p}">${p}</a>`;
    } else if (p === 4 || p === pagination.pages - 3) {
      html += `<span style="color:var(--text-muted);padding:var(--space-8);">...</span>`;
    }
  }

  if (pagination.has_next) {
    html += `<a href="${escapeHtml(pageUrl(pagination.current_page + 1))}" class="btn btn-outline btn-sm" data-page="${pagination.current_page + 1}">
                Suivant <i class="fas fa-chevron-right"></i>
            </a>`;
  }

  container.innerHTML = html;
  container.style.display = "flex";
}

async function loadCatalog(): Promise<void> {
  const sequence: number = ++loadSequence;
  const grid: HTMLElement | null = byId("moviesGrid");
  const count: HTMLElement | null = byId("moviesCount");
  const paginationEl: HTMLElement | null = byId("moviesPagination");

  showOnlyBlocks("moviesLoading");
  if (count) count.textContent = "Chargement…";

  try {
    const params: URLSearchParams = new URLSearchParams();
    params.set("page", String(state.page));
    params.set("per_page", String(PER_PAGE));
    if (state.genre) params.set("genre", state.genre);
    if (state.access) params.set("access", state.access);
    if (state.type) params.set("type", state.type);
    if (state.search) params.set("search", state.search);
    // L'option « Titre A-Z » vaut `title` dans l'URL (comme la page Jinja) ;
    // l'API attend `title_asc`.
    params.set("sort", state.sort === "title" ? "title_asc" : state.sort);

    const requests: [Promise<MoviesListResponse>, Promise<GenresResponse>] = [
      api.get<MoviesListResponse>(`/api/movies/?${params.toString()}`, activeSignal),
      cachedGenres
        ? Promise.resolve({ status: "success", data: cachedGenres })
        : api.get<GenresResponse>("/api/movies/genres", activeSignal),
    ];
    const [moviesResponse, genresResponse] = await Promise.all(requests);
    if (sequence !== loadSequence) return; // une navigation plus récente a pris le relais

    cachedGenres = genresResponse.data;
    renderGenres(genresResponse.data);
    syncControlsFromState();

    if (grid) {
      grid.innerHTML = moviesResponse.data.map(catalogCard).join("");
      bindMovieCards(grid);
    }
    if (count) count.textContent = `${moviesResponse.pagination.total} résultat(s)`;
    const searchInfo: HTMLElement | null = byId("searchInfo");
    if (searchInfo) {
      searchInfo.innerHTML = state.search
        ? `Résultats pour « ${escapeHtml(state.search)} » — <a href="/movies">effacer la recherche</a>`
        : "";
    }
    renderPagination(moviesResponse.pagination);
    showOnlyBlocks(moviesResponse.data.length === 0 ? "moviesEmpty" : null);
  } catch (error) {
    if (sequence !== loadSequence) return;
    if (grid) grid.innerHTML = "";
    if (count) count.textContent = "0 résultat(s)";
    if (paginationEl) {
      paginationEl.innerHTML = "";
      paginationEl.style.display = "none";
    }
    setTextById("moviesErrorMessage", errorMessage(error, "Impossible de charger les films."));
    showOnlyBlocks("moviesError");
  }
}

// ------------------------------------------------------------------ liaisons

function bindCatalogControls(): void {
  const filters: HTMLElement | null = byId("genreFilters");
  filters?.addEventListener("click", (event: MouseEvent) => {
    const target: Element | null = event.target instanceof Element ? event.target : null;
    const anchor: HTMLAnchorElement | null =
      target?.closest<HTMLAnchorElement>("[data-filter-kind]") ?? null;
    if (!anchor) return;
    event.preventDefault();

    const kind: string | undefined = anchor.dataset.filterKind;
    const value: string = anchor.dataset.filterValue ?? "";
    if (kind === "genre") {
      // Même paramètres que le lien Jinja : genre seul, reste réinitialisé.
      applyState({ genre: value, access: "", type: "", sort: "newest", page: 1 });
    } else if (kind === "access") {
      applyState({ access: value, genre: "", type: "", sort: "newest", page: 1 });
    }
  });

  const typeFilter: HTMLSelectElement | null = byId<HTMLSelectElement>("typeFilter");
  typeFilter?.addEventListener("change", () => {
    applyState({ type: typeFilter.value, page: 1 });
  });

  const sortFilter: HTMLSelectElement | null = byId<HTMLSelectElement>("sortFilter");
  sortFilter?.addEventListener("change", () => {
    applyState({ sort: sortFilter.value, page: 1 });
  });

  const pagination: HTMLElement | null = byId("moviesPagination");
  pagination?.addEventListener("click", (event: MouseEvent) => {
    const target: Element | null = event.target instanceof Element ? event.target : null;
    const anchor: HTMLAnchorElement | null = target?.closest<HTMLAnchorElement>("a[data-page]") ?? null;
    if (!anchor) return;
    event.preventDefault();
    const page: number = Number.parseInt(anchor.dataset.page ?? "1", 10);
    applyState({ page: Number.isNaN(page) || page < 1 ? 1 : page });
  });

  byId("moviesRetryBtn")?.addEventListener("click", () => {
    void loadCatalog();
  });

  // Pas d'écouteur popstate propre : le routeur SPA remonte la page
  // à chaque changement d'URL (précédent/suivant), l'état est relu alors.
}

export async function mountPage(ctx: PageContext): Promise<void> {
  activeSignal = ctx.signal;
  state = readStateFromUrl();
  bindCatalogControls();
  syncControlsFromState();
  void loadCatalog();
}
