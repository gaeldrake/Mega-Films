/**
 * Admin — Gestion des films (`/admin/movies`) : liste paginée avec
 * recherche et filtre de type via `GET /api/admin/movies`, bascule
 * « à la une » (`POST /admin/movies/<id>/toggle-featured`, route JSON
 * existante) et suppression (`DELETE /api/movies/<id>`).
 */

import { initAdminPage } from "./admin";
import { API_BASE, apiUrl, api, errorMessage, getCsrfToken } from "./api";
import { byId, escapeHtml, safeUrl } from "./dom";
import { spaNavigate, spaReload } from "./nav";
import type { PageContext } from "./router";

let activeSignal: AbortSignal | undefined;
import { guardAdminUser, setTextById, setVisibleById } from "./shell";
import type { AdminMoviesResponse, AdminPagination, MovieDetail } from "./types/api";

/** Ligne admin : `MovieDetail` (contient `director`) + `is_published` ajouté par l'API. */
type AdminMovie = MovieDetail & { is_published: boolean };

function posterUrl(raw: string | null, id: number): string {
  const value: string = raw?.trim() ?? "";
  if (!value) return `https://picsum.photos/seed/${id}/80/120`;
  return safeUrl(value.startsWith("uploads/") ? `${API_BASE}/static/${value}` : value);
}

function movieRow(movie: AdminMovie): string {
  const genre: string = movie.genres[0]?.name ?? "—";
  const director: string = movie.director ?? "—";
  const isMovie: boolean = movie.content_type === "movie";
  const typeStyle: string = isMovie
    ? "background:rgba(124,92,252,0.12);color:var(--primary-light);"
    : "background:rgba(0,229,200,0.12);color:var(--accent);";
  return `
        <tr>
          <td>
            <div class="table-item">
              <img src="${posterUrl(movie.poster, movie.id)}" class="table-thumb portrait" alt="${escapeHtml(movie.title)}" loading="lazy">
              <div class="table-item-info">
                <strong>${escapeHtml(movie.title)}</strong>
                <span>${escapeHtml(genre)} · ${escapeHtml(director)}</span>
              </div>
            </div>
          </td>
          <td style="color:var(--text-muted);">${escapeHtml(movie.year)}</td>
          <td>
            <span style="font-size:var(--font-size-xs);padding:var(--space-3) var(--space-8);border-radius:var(--radius-4);${typeStyle}">
              ${isMovie ? "Film" : "Série"}
            </span>
          </td>
          <td><span class="badge badge-hd">${escapeHtml(movie.quality)}</span></td>
          <td><span class="status-dot ${movie.access_type === "premium" ? "premium" : "free"}">${movie.access_type === "premium" ? "Premium" : "Gratuit"}</span></td>
          <td style="color:var(--text-secondary);font-size:var(--font-size-sm);">${escapeHtml(movie.views_count)}</td>
          <td><span style="color:var(--warning);font-weight:700;font-size:var(--font-size-sm);">⭐ ${escapeHtml(movie.rating)}</span></td>
          <td>
            <span class="status-dot ${movie.is_published ? "active" : "inactive"}">
              ${movie.is_published ? "Publié" : "Brouillon"}
            </span>
          </td>
          <td>
            <div class="table-actions">
              <a href="/movie/${escapeHtml(movie.slug)}" class="action-btn" target="_blank" title="Voir"><i class="fas fa-eye"></i></a>
              <button type="button" class="action-btn ${movie.is_featured ? "success" : ""}" data-toggle-featured="${movie.id}" title="${movie.is_featured ? "Retirer featured" : "Mettre en avant"}">
                <i class="fas fa-star"></i>
              </button>
              <button type="button" class="action-btn danger" data-delete-movie="${movie.id}" data-movie-title="${escapeHtml(movie.title)}" title="Supprimer"><i class="fas fa-trash"></i></button>
            </div>
          </td>
        </tr>`;
}

/** Pages affichées comme `pagination.iter_pages(1, 1, 2, 2)` de Flask-SQLAlchemy. */
function iterPages(page: number, pages: number): (number | null)[] {
  const out: (number | null)[] = [];
  let last: number | null = null;
  for (let p = 1; p <= pages; p += 1) {
    const shown: boolean =
      p <= 1 || p > pages - 1 || (p >= page - 2 && p <= page + 2);
    if (!shown) continue;
    if (last !== null && p !== last + 1) out.push(null);
    out.push(p);
    last = p;
  }
  return out;
}

function readStateFromUrl(): { page: number; search: string; type: string } {
  const params: URLSearchParams = new URLSearchParams(window.location.search);
  const page: number = Number.parseInt(params.get("page") ?? "1", 10);
  return {
    page: Number.isFinite(page) && page > 0 ? page : 1,
    search: params.get("search") ?? "",
    type: params.get("type") ?? "",
  };
}

function paginationUrl(page: number, search: string, type: string): string {
  const params: URLSearchParams = new URLSearchParams();
  if (page > 1) params.set("page", String(page));
  if (search) params.set("search", search);
  if (type) params.set("type", type);
  const qs: string = params.toString();
  return qs ? `/admin/movies?${qs}` : "/admin/movies";
}

let loadSeq: number = 0;

async function loadMovies(): Promise<void> {
  const seq: number = ++loadSeq;
  const { page, search, type } = readStateFromUrl();
  const body: HTMLElement | null = byId("moviesBody");
  if (body) {
    body.innerHTML =
      '<tr><td colspan="9" style="text-align:center;color:var(--text-muted);padding:var(--space-48);">Chargement...</td></tr>';
  }

  const params: URLSearchParams = new URLSearchParams({ page: String(page) });
  if (search) params.set("search", search);
  if (type) params.set("type", type);

  try {
    const response: AdminMoviesResponse = await api.get<AdminMoviesResponse>(
      `/api/admin/movies?${params.toString()}`,
    );
    if (seq !== loadSeq) return;
    const pagination: AdminPagination = response.pagination;

    setTextById("totalContentsLabel", `${pagination.total} contenus dans le catalogue`);

    if (body) {
      body.innerHTML =
        response.data.length > 0
          ? response.data.map((movie: MovieDetail) => movieRow(movie as AdminMovie)).join("")
          : '<tr><td colspan="9" style="text-align:center;color:var(--text-muted);padding:var(--space-48);"><i class="fas fa-film" style="font-size:var(--font-size-xl);display:block;margin-bottom:8px;opacity:0.3;"></i>Aucun film</td></tr>';
      bindRowActions(body);
    }

    const footer: HTMLElement | null = byId("tableFooter");
    if (footer) footer.style.display = pagination.pages > 1 ? "" : "none";
    setTextById(
      "pageInfo",
      `Page ${pagination.page} sur ${pagination.pages} · ${pagination.total} films`,
    );

    const bar: HTMLElement | null = byId("paginationBar");
    if (bar) {
      let html = "";
      if (pagination.has_prev && pagination.prev_num !== null) {
        html += `<a href="${paginationUrl(pagination.prev_num, search, type)}" class="page-btn"><i class="fas fa-chevron-left"></i></a>`;
      }
      for (const p of iterPages(pagination.page, pagination.pages)) {
        if (p === null) {
          html += '<span class="page-btn" style="cursor:default;opacity:0.4;">…</span>';
        } else {
          html += `<a href="${paginationUrl(p, search, type)}" class="page-btn ${p === pagination.page ? "active" : ""}">${p}</a>`;
        }
      }
      if (pagination.has_next && pagination.next_num !== null) {
        html += `<a href="${paginationUrl(pagination.next_num, search, type)}" class="page-btn"><i class="fas fa-chevron-right"></i></a>`;
      }
      bar.innerHTML = html;
    }
  } catch (error) {
    if (seq !== loadSeq) return;
    showAdminError(error);
  }
}

async function toggleFeatured(movieId: string, btn: HTMLButtonElement): Promise<void> {
  try {
    const resp: Response = await fetch(apiUrl(`/admin/movies/${movieId}/toggle-featured`), {
      method: "POST",
      headers: { "X-CSRFToken": getCsrfToken() },
      credentials: "include",
    });
    if (!resp.ok) throw new Error("Erreur serveur");
    const data: { status: string; is_featured: boolean } =
      (await resp.json()) as { status: string; is_featured: boolean };
    btn.classList.toggle("success", data.is_featured);
    btn.title = data.is_featured ? "Retirer featured" : "Mettre en avant";
  } catch (error) {
    showAdminError(error);
  }
}

function bindRowActions(container: HTMLElement): void {
  container
    .querySelectorAll<HTMLButtonElement>("[data-toggle-featured]")
    .forEach((btn: HTMLButtonElement) => {
      btn.addEventListener("click", () => {
        void toggleFeatured(btn.dataset.toggleFeatured ?? "", btn);
      });
    });

  container
    .querySelectorAll<HTMLButtonElement>("[data-delete-movie]")
    .forEach((btn: HTMLButtonElement) => {
      btn.addEventListener("click", async () => {
        if (!confirm(`Supprimer « ${btn.dataset.movieTitle ?? ""} » ?`)) return;
        try {
          await api.del<{ status: string }>(`/api/movies/${btn.dataset.deleteMovie ?? ""}`);
          await loadMovies();
        } catch (error) {
          showAdminError(error);
        }
      });
    });
}

function showAdminError(error: unknown): void {
  setVisibleById("adminLoading", false);
  setVisibleById("adminContent", false);
  setTextById("adminErrorMessage", errorMessage(error, "Impossible de charger les données."));
  setVisibleById("adminError", true);
}

export async function mountPage(ctx: PageContext): Promise<(() => void) | void> {
  activeSignal = ctx.signal;
  const admin = ctx.user;
  if (!guardAdminUser(admin)) return;
  const cleanupAdmin: () => void = initAdminPage(ctx.signal);
  byId("adminRetryBtn")?.addEventListener("click", () => {
    spaReload();
  });
  if (admin) {
    const state = readStateFromUrl();
    const typeSelect: HTMLSelectElement | null = byId<HTMLSelectElement>("typeSelect");
    if (typeSelect) {
      typeSelect.value = state.type;
      typeSelect.addEventListener("change", () => {
        const params: URLSearchParams = new URLSearchParams(window.location.search);
        params.delete("page");
        const v: string = typeSelect.value;
        if (v) params.set("type", v);
        else params.delete("type");
        const qs: string = params.toString();
        window.history.pushState(null, "", qs ? `/admin/movies?${qs}` : "/admin/movies");
        void loadMovies();
      });
    }
    const searchInput: HTMLInputElement | null = byId<HTMLInputElement>("searchInput");
    if (searchInput) searchInput.value = state.search;
  
    byId<HTMLFormElement>("moviesFilterForm")?.addEventListener("submit", (e: SubmitEvent) => {
      e.preventDefault();
      const params: URLSearchParams = new URLSearchParams();
      const s: string = searchInput?.value.trim() ?? "";
      const t: string = typeSelect?.value ?? "";
      if (s) params.set("search", s);
      if (t) params.set("type", t);
      const qs: string = params.toString();
      window.history.pushState(null, "", qs ? `/admin/movies?${qs}` : "/admin/movies");
      void loadMovies();
    });
  
    window.addEventListener("popstate", () => {
      const s = readStateFromUrl();
      if (searchInput) searchInput.value = s.search;
      if (typeSelect) typeSelect.value = s.type;
      void loadMovies();
    });
  
    setVisibleById("adminLoading", false);
    setVisibleById("adminContent", true);
    await loadMovies();
  }
  return cleanupAdmin;
}
