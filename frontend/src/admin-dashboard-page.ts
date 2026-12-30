/**
 * Admin — Tableau de bord (`/admin`) : compteurs, derniers inscrits,
 * répartition des plans, top films et films populaires via
 * `GET /api/admin/dashboard`. Suppression d'un film depuis le tableau
 * via `DELETE /api/movies/<id>` (admin uniquement).
 */

import { initAdminPage } from "./admin";
import { API_BASE, api, errorMessage } from "./api";
import { byId, escapeHtml, safeUrl } from "./dom";
import { spaNavigate, spaReload } from "./nav";
import type { PageContext } from "./router";

let activeSignal: AbortSignal | undefined;
import { guardAdminUser, setTextById, setVisibleById } from "./shell";
import type { AdminDashboardResponse, AdminUser, Movie } from "./types/api";

function formatDateFr(iso: string | null): string {
  const match: RegExpMatchArray | null = iso?.match(/^(\d{4})-(\d{2})-(\d{2})/) ?? null;
  return match ? `${match[3]}/${match[2]}/${match[1]}` : "";
}

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function posterUrl(raw: string | null, id: number, w: number, h: number): string {
  const value: string = raw?.trim() ?? "";
  if (!value) return `https://picsum.photos/seed/${id}/${w}/${h}`;
  return safeUrl(value.startsWith("uploads/") ? `${API_BASE}/static/${value}` : value);
}

function recentUserRow(user: AdminUser): string {
  const initial: string = (user.username.charAt(0) || "?").toUpperCase();
  const role: string = user.is_admin ? "Admin" : "Membre";
  const planBadge: string =
    user.plan !== "free"
      ? `<span class="badge badge-premium"><i class="fas fa-crown"></i> ${escapeHtml(capitalize(user.plan))}</span>`
      : '<span class="badge badge-free">Gratuit</span>';
  return `
          <tr>
            <td>
              <div class="table-item">
                <div style="width:34px;height:34px;border-radius:50%;background:var(--gradient-primary);display:flex;align-items:center;justify-content:center;font-weight:800;font-size:var(--font-size-sm);color:white;flex-shrink:0;">${escapeHtml(initial)}</div>
                <div class="table-item-info">
                  <strong>${escapeHtml(user.username)}</strong>
                  <span>${role}</span>
                </div>
              </div>
            </td>
            <td style="color:var(--text-muted);font-size:var(--font-size-sm);">${escapeHtml(user.email)}</td>
            <td>${planBadge}</td>
            <td style="color:var(--text-muted);font-size:var(--font-size-xs);">${formatDateFr(user.created_at)}</td>
          </tr>`;
}

function planBar(name: string, count: number, color: string, total: number): string {
  const pct: number = Math.min(100, Math.trunc((count / total) * 100));
  return `
      <div style="margin-bottom:10px;">
        <div style="display:flex;justify-content:space-between;margin-bottom:4px;">
          <span style="font-size:var(--font-size-xs);color:var(--text-secondary);">${escapeHtml(name)}</span>
          <span style="font-size:var(--font-size-xs);font-weight:700;color:${escapeHtml(color)};">${count}</span>
        </div>
        <div style="height:6px;background:var(--border);border-radius:var(--radius-3);overflow:hidden;">
          <div style="height:100%;width:${pct}%;background:${escapeHtml(color)};border-radius:var(--radius-3);"></div>
        </div>
      </div>`;
}

function topMovieRow(movie: Movie, index: number): string {
  return `
      <div style="display:flex;align-items:center;gap:var(--space-10);margin-bottom:10px;">
        <span style="color:var(--text-muted);font-size:var(--font-size-2xs);font-weight:700;width:16px;text-align:center;">${index + 1}</span>
        <div style="flex:1;min-width:0;">
          <div style="font-size:var(--font-size-sm);font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escapeHtml(movie.title)}</div>
          <div style="font-size:var(--font-size-2xs);color:var(--text-muted);">${escapeHtml(movie.views_count)} vues</div>
        </div>
        <span style="font-size:var(--font-size-2xs);color:var(--warning);font-weight:700;">⭐ ${escapeHtml(movie.rating)}</span>
      </div>`;
}

function popularMovieRow(movie: Movie): string {
  const genre: string = movie.genres[0]?.name ?? "N/A";
  const access: string = movie.access_type === "premium" ? "Premium" : "Gratuit";
  return `
        <tr>
          <td>
            <div class="table-item">
              <img src="${posterUrl(movie.poster, movie.id, 80, 120)}" class="table-thumb portrait" alt="${escapeHtml(movie.title)}">
              <div class="table-item-info">
                <strong>${escapeHtml(movie.title)}</strong>
                <span>${escapeHtml(genre)}</span>
              </div>
            </div>
          </td>
          <td style="color:var(--text-muted);">${escapeHtml(movie.year)}</td>
          <td><span class="badge badge-hd">${escapeHtml(movie.quality)}</span></td>
          <td>
            <span class="status-dot ${movie.access_type === "premium" ? "premium" : "free"}">
              ${access}
            </span>
          </td>
          <td style="color:var(--text-secondary);">${escapeHtml(movie.views_count)}</td>
          <td style="color:var(--warning);font-weight:700;">⭐ ${escapeHtml(movie.rating)}</td>
          <td>
            <div class="table-actions">
              <a href="/movie/${escapeHtml(movie.slug)}" class="action-btn" target="_blank"><i class="fas fa-eye"></i></a>
              <button type="button" class="action-btn danger" data-delete-movie="${movie.id}" data-movie-title="${escapeHtml(movie.title)}"><i class="fas fa-trash"></i></button>
            </div>
          </td>
        </tr>`;
}

function bindDeleteButtons(container: HTMLElement): void {
  container.querySelectorAll<HTMLButtonElement>("[data-delete-movie]").forEach((btn: HTMLButtonElement) => {
    btn.addEventListener("click", async () => {
      const title: string = btn.dataset.movieTitle ?? "";
      if (!confirm(`Supprimer ${title} ?`)) return;
      try {
        await api.del<{ status: string; message?: string }>(
          `/api/movies/${btn.dataset.deleteMovie ?? ""}`,
        );
        window.location.reload();
      } catch (error) {
        setTextById("adminErrorMessage", errorMessage(error, "Suppression impossible."));
        setVisibleById("adminError", true);
      }
    });
  });
}

function showAdminError(error: unknown): void {
  setVisibleById("adminLoading", false);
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
    setTextById("welcomeUsername", admin.username);
    try {
      const response: AdminDashboardResponse = await api.get<AdminDashboardResponse>(
        "/api/admin/dashboard",
      );
      const { stats, recent_users, popular_movies } = response.data;
  
      setTextById("statTotalUsers", String(stats.total_users));
      setTextById("statTotalMovies", String(stats.total_movies));
      setTextById("statPremiumUsers", String(stats.premium_users));
      setTextById("statTotalTracks", String(stats.total_tracks));
      setTextById("monthlyRevenue", `${stats.monthly_revenue}€`);
  
      const total: number = Math.max(stats.total_users, 1);
      const freeCount: number = stats.total_users - stats.premium_users;
      const dist: HTMLElement | null = byId("planDistribution");
      if (dist) {
        dist.innerHTML =
          planBar("Premium", stats.premium_users, "var(--warning)", total) +
          planBar("Gratuit", freeCount, "var(--accent)", total);
      }
  
      const usersBody: HTMLElement | null = byId("recentUsersBody");
      if (usersBody) {
        usersBody.innerHTML =
          recent_users.length > 0
            ? recent_users.map(recentUserRow).join("")
            : '<tr><td colspan="4" style="text-align:center;color:var(--text-muted);padding:var(--space-32);">Aucun utilisateur</td></tr>';
      }
  
      const topList: HTMLElement | null = byId("topMoviesList");
      if (topList) {
        topList.innerHTML =
          popular_movies.length > 0
            ? popular_movies.map(topMovieRow).join("")
            : '<p style="color:var(--text-muted);font-size:var(--font-size-xs);text-align:center;">Aucun film</p>';
      }
  
      const moviesBody: HTMLElement | null = byId("popularMoviesBody");
      if (moviesBody) {
        moviesBody.innerHTML =
          popular_movies.length > 0
            ? popular_movies.map(popularMovieRow).join("")
            : '<tr><td colspan="7" style="text-align:center;color:var(--text-muted);padding:var(--space-32);">Aucun film ajouté</td></tr>';
        bindDeleteButtons(moviesBody);
      }
  
      setVisibleById("adminLoading", false);
      setVisibleById("adminContent", true);
    } catch (error) {
      showAdminError(error);
    }
  }
  return cleanupAdmin;
}
