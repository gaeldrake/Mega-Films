/**
 * Admin — Gestion musique (`/admin/music`) : liste paginée des pistes
 * via `GET /api/admin/tracks`, suppression via
 * `DELETE /api/music/tracks/<id>` (admin uniquement).
 */

import { initAdminPage } from "./admin";
import { API_BASE, api, errorMessage } from "./api";
import { byId, escapeHtml, safeUrl } from "./dom";
import { spaNavigate, spaReload } from "./nav";
import type { PageContext } from "./router";

let activeSignal: AbortSignal | undefined;
import { guardAdminUser, setTextById, setVisibleById } from "./shell";
import type { AdminPagination, AdminTracksResponse, Track } from "./types/api";

function coverUrl(raw: string | null, id: number): string {
  const value: string = raw?.trim() ?? "";
  if (!value) return `https://picsum.photos/seed/t${id}/100/100`;
  return safeUrl(value.startsWith("uploads/") ? `${API_BASE}/static/${value}` : value);
}

/** Durée en secondes → `m:ss` (comme le template Jinja), `—` si absente. */
function formatDuration(seconds: number | null): string {
  if (!seconds) return "—";
  const m: number = Math.trunc(seconds / 60);
  const s: number = seconds % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

function trackRow(track: Track): string {
  const trending: string = track.is_trending
    ? '<span style="color:var(--warning);font-size:var(--font-size-xs);font-weight:600;"><i class="fas fa-fire"></i> Tendance</span>'
    : '<span style="color:var(--text-muted);font-size:var(--font-size-xs);">—</span>';
  return `
        <tr>
          <td>
            <div class="table-item">
              <img src="${coverUrl(track.cover, track.id)}" class="table-thumb" alt="${escapeHtml(track.title)}" loading="lazy">
              <div class="table-item-info">
                <strong>${escapeHtml(track.title)}</strong>
                <span>#${track.id}</span>
              </div>
            </div>
          </td>
          <td style="font-size:var(--font-size-sm);">${escapeHtml(track.artist?.name ?? "—")}</td>
          <td style="font-size:var(--font-size-sm);color:var(--text-muted);">${formatDuration(track.duration)}</td>
          <td>
            <span class="status-dot ${track.access_type === "premium" ? "premium" : "free"}">
              ${track.access_type === "premium" ? "Premium" : "Gratuit"}
            </span>
          </td>
          <td style="font-size:var(--font-size-sm);color:var(--text-secondary);">${escapeHtml(track.play_count)}</td>
          <td>${trending}</td>
          <td>
            <div class="table-actions">
              <button type="button" class="action-btn danger" data-delete-track="${track.id}" data-track-title="${escapeHtml(track.title)}" title="Supprimer"><i class="fas fa-trash"></i></button>
            </div>
          </td>
        </tr>`;
}

/** Pages affichées comme `pagination.iter_pages(1, 1, 2, 2)` de Flask-SQLAlchemy. */
function iterPages(page: number, pages: number): (number | null)[] {
  const out: (number | null)[] = [];
  let last: number | null = null;
  for (let p = 1; p <= pages; p += 1) {
    const shown: boolean = p <= 1 || p > pages - 1 || (p >= page - 2 && p <= page + 2);
    if (!shown) continue;
    if (last !== null && p !== last + 1) out.push(null);
    out.push(p);
    last = p;
  }
  return out;
}

function pageFromUrl(): number {
  const page: number = Number.parseInt(
    new URLSearchParams(window.location.search).get("page") ?? "1",
    10,
  );
  return Number.isFinite(page) && page > 0 ? page : 1;
}

function showAdminError(error: unknown): void {
  setVisibleById("adminLoading", false);
  setVisibleById("adminContent", false);
  setTextById("adminErrorMessage", errorMessage(error, "Impossible de charger les données."));
  setVisibleById("adminError", true);
}

let loadSeq: number = 0;

async function loadTracks(): Promise<void> {
  const seq: number = ++loadSeq;
  const page: number = pageFromUrl();
  try {
    const response: AdminTracksResponse = await api.get<AdminTracksResponse>(
      `/api/admin/tracks?page=${page}`,
    );
    if (seq !== loadSeq) return;
    const pagination: AdminPagination = response.pagination;

    setTextById("totalTracksLabel", `${pagination.total} pistes dans le catalogue`);

    const body: HTMLElement | null = byId("tracksBody");
    if (body) {
      body.innerHTML =
        response.data.length > 0
          ? response.data.map(trackRow).join("")
          : '<tr><td colspan="7" style="text-align:center;color:var(--text-muted);padding:var(--space-48);"><i class="fas fa-music" style="font-size:var(--font-size-xl);display:block;margin-bottom:8px;opacity:0.3;"></i>Aucune piste musicale</td></tr>';
      body
        .querySelectorAll<HTMLButtonElement>("[data-delete-track]")
        .forEach((btn: HTMLButtonElement) => {
          btn.addEventListener("click", async () => {
            if (!confirm(`Supprimer « ${btn.dataset.trackTitle ?? ""} » ?`)) return;
            try {
              await api.del<{ status: string }>(
                `/api/music/tracks/${btn.dataset.deleteTrack ?? ""}`,
              );
              await loadTracks();
            } catch (error) {
              showAdminError(error);
            }
          });
        });
    }

    const footer: HTMLElement | null = byId("tableFooter");
    if (footer) footer.style.display = pagination.pages > 1 ? "" : "none";
    setTextById(
      "pageInfo",
      `Page ${pagination.page} sur ${pagination.pages} · ${pagination.total} pistes`,
    );

    const bar: HTMLElement | null = byId("paginationBar");
    if (bar) {
      let html = "";
      if (pagination.has_prev && pagination.prev_num !== null) {
        html += `<a href="/admin/music?page=${pagination.prev_num}" class="page-btn"><i class="fas fa-chevron-left"></i></a>`;
      }
      for (const p of iterPages(pagination.page, pagination.pages)) {
        if (p === null) {
          html += '<span class="page-btn" style="cursor:default;opacity:0.4;">…</span>';
        } else {
          html += `<a href="/admin/music?page=${p}" class="page-btn ${p === pagination.page ? "active" : ""}">${p}</a>`;
        }
      }
      if (pagination.has_next && pagination.next_num !== null) {
        html += `<a href="/admin/music?page=${pagination.next_num}" class="page-btn"><i class="fas fa-chevron-right"></i></a>`;
      }
      bar.innerHTML = html;
    }
  } catch (error) {
    if (seq !== loadSeq) return;
    showAdminError(error);
  }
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
    setVisibleById("adminLoading", false);
    setVisibleById("adminContent", true);
    await loadTracks();
  }
  return cleanupAdmin;
}
