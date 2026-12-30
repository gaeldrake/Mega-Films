/**
 * Admin — Statistiques (`/admin/stats`) : KPI, répartition des plans et
 * top contenus via `GET /api/admin/stats`. Le graphique d'activité
 * reste simulé (hauteurs aléatoires, comme `range(10,100)|random`
 * dans le template Jinja d'origine).
 */

import { initAdminPage } from "./admin";
import { API_BASE, api, errorMessage } from "./api";
import { byId, escapeHtml, safeUrl } from "./dom";
import { spaNavigate, spaReload } from "./nav";
import type { PageContext } from "./router";

let activeSignal: AbortSignal | undefined;
import { guardAdminUser, setTextById, setVisibleById } from "./shell";
import type { AdminStatsCounters, AdminStatsResponse, Movie, Track } from "./types/api";

function posterUrl(raw: string | null, id: number): string {
  const value: string = raw?.trim() ?? "";
  if (!value) return `https://picsum.photos/seed/${id}/60/90`;
  return safeUrl(value.startsWith("uploads/") ? `${API_BASE}/static/${value}` : value);
}

function coverUrl(raw: string | null, id: number): string {
  const value: string = raw?.trim() ?? "";
  if (!value) return `https://picsum.photos/seed/t${id}/60/60`;
  return safeUrl(value.startsWith("uploads/") ? `${API_BASE}/static/${value}` : value);
}

function renderActivityChart(): void {
  const chart: HTMLElement | null = byId("actChart");
  if (!chart) return;
  let html = "";
  for (let i = 0; i < 30; i += 1) {
    const height: number = 10 + Math.floor(Math.random() * 90);
    html += `<div style="flex:1;display:flex;flex-direction:column-reverse;gap:var(--space-2);height:100%;"><div class="chart-bar-v" style="background:rgba(124,92,252,0.3);border-radius:var(--radius-2) var(--radius-2) 0 0;height:${height}%;transition:0.2s;"></div></div>`;
  }
  chart.innerHTML = html;
}

function planBar(name: string, count: number, color: string, total: number): string {
  if (count <= 0) return "";
  const pct: number = Math.trunc((count / total) * 100);
  const width: number = Math.min(pct, 100);
  return `
    <div style="margin-bottom:14px;">
      <div style="display:flex;justify-content:space-between;margin-bottom:5px;">
        <span style="font-size:var(--font-size-sm);color:var(--text-secondary);">${escapeHtml(name)}</span>
        <span style="font-size:var(--font-size-sm);font-weight:700;color:${escapeHtml(color)};">${count} (${pct}%)</span>
      </div>
      <div style="height:8px;background:var(--border);border-radius:var(--radius-4);overflow:hidden;">
        <div style="height:100%;width:${width}%;background:${escapeHtml(color)};border-radius:var(--radius-4);transition:width 1s ease;"></div>
      </div>
    </div>`;
}

function topMovieRow(movie: Movie, index: number): string {
  return `
        <tr>
          <td style="color:var(--text-muted);font-weight:700;">${index + 1}</td>
          <td>
            <div style="display:flex;align-items:center;gap:var(--space-10);">
              <img src="${posterUrl(movie.poster, movie.id)}" style="width:28px;height:42px;object-fit:cover;border-radius:var(--radius-4);flex-shrink:0;">
              <div>
                <div style="font-size:var(--font-size-sm);font-weight:600;">${escapeHtml(movie.title)}</div>
                <div style="font-size:var(--font-size-2xs);color:var(--text-muted);">${escapeHtml(movie.year)}</div>
              </div>
            </div>
          </td>
          <td style="color:var(--primary-light);font-weight:600;">${escapeHtml(movie.views_count)}</td>
          <td style="color:var(--warning);font-weight:700;">⭐ ${escapeHtml(movie.rating)}</td>
        </tr>`;
}

function topTrackRow(track: Track, index: number): string {
  return `
        <tr>
          <td style="color:var(--text-muted);font-weight:700;">${index + 1}</td>
          <td>
            <div style="display:flex;align-items:center;gap:var(--space-10);">
              <img src="${coverUrl(track.cover, track.id)}" style="width:36px;height:36px;object-fit:cover;border-radius:var(--radius-6);flex-shrink:0;">
              <div>
                <div style="font-size:var(--font-size-sm);font-weight:600;">${escapeHtml(track.title)}</div>
                <div style="font-size:var(--font-size-2xs);color:var(--text-muted);">${escapeHtml(track.artist?.name ?? "—")}</div>
              </div>
            </div>
          </td>
          <td style="color:var(--accent);font-weight:600;">${escapeHtml(track.play_count)}</td>
          <td><span class="status-dot ${track.access_type === "premium" ? "premium" : "free"}">${track.access_type === "premium" ? "Premium" : "Gratuit"}</span></td>
        </tr>`;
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
    try {
      const response: AdminStatsResponse = await api.get<AdminStatsResponse>("/api/admin/stats", activeSignal);
      const stats: AdminStatsCounters = response.data.stats;
  
      setTextById("kpiTotalViews", String(stats.total_views));
      setTextById("kpiTotalPlays", String(stats.total_plays));
      setTextById("kpiNewUsers", String(stats.new_users));
      setTextById("kpiRevenue", `${Math.round(stats.revenue)}€`);
      setTextById("sideMovies", String(stats.movies));
      setTextById("sideTracks", String(stats.tracks));
  
      renderActivityChart();
  
      const total: number = Math.max(stats.users, 1);
      const freeCount: number = stats.users - stats.premium_users;
      const dist: HTMLElement | null = byId("planDistribution");
      if (dist) {
        dist.innerHTML =
          planBar("Gratuit", freeCount, "var(--accent)", total) +
          planBar("Premium", stats.premium_users, "var(--warning)", total) +
          planBar("Family", stats.family_users, "var(--success)", total) +
          planBar("Basic", stats.basic_users, "var(--primary-light)", total);
      }
  
      const moviesBody: HTMLElement | null = byId("topMoviesBody");
      if (moviesBody) {
        moviesBody.innerHTML =
          response.data.top_movies.length > 0
            ? response.data.top_movies.map(topMovieRow).join("")
            : '<tr><td colspan="4" style="text-align:center;color:var(--text-muted);padding:var(--space-24);">Aucune donnée</td></tr>';
      }
  
      const tracksBody: HTMLElement | null = byId("topTracksBody");
      if (tracksBody) {
        tracksBody.innerHTML =
          response.data.top_tracks.length > 0
            ? response.data.top_tracks.map(topTrackRow).join("")
            : '<tr><td colspan="4" style="text-align:center;color:var(--text-muted);padding:var(--space-24);">Aucune donnée</td></tr>';
      }
  
      setVisibleById("adminLoading", false);
      setVisibleById("adminContent", true);
    } catch (error) {
      showAdminError(error);
    }
  }
  return cleanupAdmin;
}
