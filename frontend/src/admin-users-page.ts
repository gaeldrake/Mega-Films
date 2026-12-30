/**
 * Admin — Gestion des utilisateurs (`/admin/users`) : liste paginée avec
 * recherche et filtre de plan via `GET /api/admin/users`, activation/
 * désactivation et changement de plan via les routes JSON existantes
 * de la page admin (`/admin/users/<id>/toggle-active|change-plan`).
 * Le menu de plan est re-lié après chaque rendu (admin.ts lie au
 * chargement du DOM, avant l'injection des lignes).
 */

import { initAdminPage } from "./admin";
import { apiUrl, api, errorMessage, getCsrfToken } from "./api";
import { byId, escapeHtml } from "./dom";
import { spaNavigate, spaReload } from "./nav";
import type { PageContext } from "./router";

let activeSignal: AbortSignal | undefined;
import { guardAdminUser, setTextById, setVisibleById } from "./shell";
import { showToast } from "./ui";
import type { AdminPagination, AdminUser, AdminUsersResponse } from "./types/api";

const PLANS: readonly string[] = ["free", "premium", "family"];

function formatDateFr(iso: string | null): string {
  const match: RegExpMatchArray | null = iso?.match(/^(\d{4})-(\d{2})-(\d{2})/) ?? null;
  return match ? `${match[3]}/${match[2]}/${match[1]}` : "";
}

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function userRow(user: AdminUser): string {
  const initial: string = (user.username.charAt(0) || "?").toUpperCase();
  const adminBadge: string = user.is_admin
    ? ' <span style="font-size:var(--font-size-2xs);background:rgba(255,77,109,0.15);color:var(--danger);padding:1px var(--space-6);border-radius:var(--radius-4);vertical-align:middle;">ADMIN</span>'
    : "";
  const planBadge: string =
    user.plan !== "free"
      ? `<span class="badge badge-premium"><i class="fas fa-crown"></i> ${escapeHtml(capitalize(user.plan))}</span>`
      : '<span class="badge badge-free">Gratuit</span>';
  const status: string = user.is_active
    ? '<span class="status-dot active">Actif</span>'
    : '<span class="status-dot inactive" style="color:var(--danger);">Désactivé</span>';

  let actions = "";
  if (!user.is_admin) {
    const verb: string = user.is_active ? "Désactiver" : "Activer";
    const icon: string = user.is_active ? "ban" : "check";
    const tone: string = user.is_active ? "danger" : "success";
    const planButtons: string = PLANS.map(
      (plan: string) =>
        `<button data-change-plan-user="${user.id}" data-change-plan-value="${plan}"
                          style="display:block;width:100%;text-align:left;padding:var(--space-8) var(--space-10);background:none;border:none;color:var(--text-secondary);font-size:var(--font-size-sm);cursor:pointer;border-radius:var(--radius-4);"
                          >${capitalize(plan)}${user.plan === plan ? " ✓" : ""}</button>`,
    ).join("");
    actions = `
              <button type="button" class="action-btn ${tone}"
                        data-toggle-active-user="${user.id}" data-username="${escapeHtml(user.username)}" data-active="${user.is_active ? "true" : "false"}"
                        title="${verb}">
                  <i class="fas fa-${icon}"></i>
                </button>
              <div style="position:relative;display:inline-block;" class="plan-dropdown">
                <button type="button" class="action-btn" title="Changer le plan"
                        data-plan-menu-user="${user.id}">
                  <i class="fas fa-crown"></i>
                </button>
                <div id="plan-menu-${user.id}" style="display:none;position:absolute;right:0;top:36px;background:var(--bg-card);border:var(--border-width) solid var(--border);border-radius:var(--radius);padding:var(--space-6);z-index:100;min-width:130px;box-shadow:var(--shadow);">
                  ${planButtons}
                </div>
              </div>`;
  }

  return `
        <tr>
          <td>
            <div class="table-item">
              <div style="width:38px;height:38px;border-radius:50%;background:var(--gradient-primary);display:flex;align-items:center;justify-content:center;font-weight:800;font-size:var(--font-size-md);color:white;flex-shrink:0;">${escapeHtml(initial)}</div>
              <div class="table-item-info">
                <strong>${escapeHtml(user.username)}${adminBadge}</strong>
                <span>ID #${user.id}</span>
              </div>
            </div>
          </td>
          <td style="font-size:var(--font-size-sm);color:var(--text-muted);">${escapeHtml(user.email)}</td>
          <td>${planBadge}</td>
          <td>${status}</td>
          <td style="font-size:var(--font-size-xs);color:var(--text-muted);">${formatDateFr(user.created_at)}</td>
          <td>
            <div class="table-actions">${actions}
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

interface UsersState {
  page: number;
  search: string;
  plan: string;
}

function readStateFromUrl(): UsersState {
  const params: URLSearchParams = new URLSearchParams(window.location.search);
  const page: number = Number.parseInt(params.get("page") ?? "1", 10);
  return {
    page: Number.isFinite(page) && page > 0 ? page : 1,
    search: params.get("search") ?? "",
    plan: params.get("plan") ?? "",
  };
}

function paginationUrl(page: number, search: string, plan: string): string {
  const params: URLSearchParams = new URLSearchParams();
  if (page > 1) params.set("page", String(page));
  if (search) params.set("search", search);
  if (plan) params.set("plan", plan);
  const qs: string = params.toString();
  return qs ? `/admin/users?${qs}` : "/admin/users";
}

function hideAllPlanMenus(): void {
  document.querySelectorAll<HTMLElement>('[id^="plan-menu-"]').forEach((m: HTMLElement) => {
    m.style.display = "none";
  });
}

async function changePlan(userId: string, plan: string): Promise<void> {
  hideAllPlanMenus();
  try {
    const r: Response = await fetch(apiUrl(`/admin/users/${userId}/change-plan`), {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-CSRFToken": getCsrfToken() },
      credentials: "include",
      signal: activeSignal,
      body: JSON.stringify({ plan }),
    });
    if (r.ok) {
      showToast(`Plan changé: ${plan}`, "success");
      setTimeout(() => {
        if (!activeSignal?.aborted) spaReload();
      }, 800);
    } else {
      showToast("Erreur", "error");
    }
  } catch {
    showToast("Erreur réseau", "error");
  }
}

async function toggleActive(btn: HTMLButtonElement): Promise<void> {
  const userId: string = btn.dataset.toggleActiveUser ?? "";
  const username: string = btn.dataset.username ?? "";
  const verb: string = btn.dataset.active === "true" ? "Désactiver" : "Activer";
  if (!confirm(`${verb} ${username} ?`)) return;
  try {
    const r: Response = await fetch(apiUrl(`/admin/users/${userId}/toggle-active`), {
      method: "POST",
      headers: { "X-CSRFToken": getCsrfToken() },
      credentials: "include",
    });
    if (!r.ok) throw new Error("Erreur serveur");
    await loadUsers();
  } catch (error) {
    showAdminError(error);
  }
}

function bindRowActions(container: HTMLElement): void {
  container
    .querySelectorAll<HTMLElement>("[data-plan-menu-user]")
    .forEach((btn: HTMLElement) => {
      btn.addEventListener("click", () => {
        const menu: HTMLElement | null = byId(`plan-menu-${btn.dataset.planMenuUser ?? ""}`);
        if (!menu) return;
        const isOpen: boolean = menu.style.display === "block";
        hideAllPlanMenus();
        menu.style.display = isOpen ? "none" : "block";
      });
    });

  container
    .querySelectorAll<HTMLElement>("[data-change-plan-user]")
    .forEach((btn: HTMLElement) => {
      btn.addEventListener("click", () => {
        void changePlan(btn.dataset.changePlanUser ?? "", btn.dataset.changePlanValue ?? "");
      });
      btn.addEventListener("mouseover", () => {
        btn.style.background = "var(--bg-elevated)";
      });
      btn.addEventListener("mouseout", () => {
        btn.style.background = "none";
      });
    });

  container
    .querySelectorAll<HTMLButtonElement>("[data-toggle-active-user]")
    .forEach((btn: HTMLButtonElement) => {
      btn.addEventListener("click", () => {
        void toggleActive(btn);
      });
    });
}

document.addEventListener("click", (e: MouseEvent) => {
  if (e.target instanceof Element && !e.target.closest(".plan-dropdown")) {
    hideAllPlanMenus();
  }
});

function showAdminError(error: unknown): void {
  setVisibleById("adminLoading", false);
  setVisibleById("adminContent", false);
  setTextById("adminErrorMessage", errorMessage(error, "Impossible de charger les données."));
  setVisibleById("adminError", true);
}

let loadSeq: number = 0;

async function loadUsers(): Promise<void> {
  const seq: number = ++loadSeq;
  const { page, search, plan } = readStateFromUrl();
  const params: URLSearchParams = new URLSearchParams({ page: String(page) });
  if (search) params.set("search", search);
  if (plan) params.set("plan", plan);

  try {
    const response: AdminUsersResponse = await api.get<AdminUsersResponse>(
      `/api/admin/users?${params.toString()}`,
    );
    if (seq !== loadSeq) return;
    const pagination: AdminPagination = response.pagination;

    setTextById("totalUsersLabel", `${pagination.total} comptes inscrits`);

    const body: HTMLElement | null = byId("usersBody");
    if (body) {
      body.innerHTML =
        response.data.length > 0
          ? response.data.map(userRow).join("")
          : '<tr><td colspan="6" style="text-align:center;color:var(--text-muted);padding:var(--space-48);">Aucun utilisateur</td></tr>';
      bindRowActions(body);
    }

    const footer: HTMLElement | null = byId("tableFooter");
    if (footer) footer.style.display = pagination.pages > 1 ? "" : "none";
    setTextById(
      "pageInfo",
      `Page ${pagination.page} sur ${pagination.pages} · ${pagination.total} utilisateurs`,
    );

    const bar: HTMLElement | null = byId("paginationBar");
    if (bar) {
      let html = "";
      if (pagination.has_prev && pagination.prev_num !== null) {
        html += `<a href="${paginationUrl(pagination.prev_num, search, plan)}" class="page-btn"><i class="fas fa-chevron-left"></i></a>`;
      }
      for (const p of iterPages(pagination.page, pagination.pages)) {
        if (p === null) {
          html += '<span class="page-btn" style="cursor:default;opacity:0.4;">…</span>';
        } else {
          html += `<a href="${paginationUrl(p, search, plan)}" class="page-btn ${p === pagination.page ? "active" : ""}">${p}</a>`;
        }
      }
      if (pagination.has_next && pagination.next_num !== null) {
        html += `<a href="${paginationUrl(pagination.next_num, search, plan)}" class="page-btn"><i class="fas fa-chevron-right"></i></a>`;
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
    const state: UsersState = readStateFromUrl();
    const planSelect: HTMLSelectElement | null = byId<HTMLSelectElement>("planSelect");
    const searchInput: HTMLInputElement | null = byId<HTMLInputElement>("searchInput");
    if (planSelect) planSelect.value = state.plan;
    if (searchInput) searchInput.value = state.search;
  
    if (planSelect) {
      planSelect.addEventListener("change", () => {
        const params: URLSearchParams = new URLSearchParams(window.location.search);
        params.delete("page");
        const v: string = planSelect.value;
        if (v) params.set("plan", v);
        else params.delete("plan");
        const qs: string = params.toString();
        window.history.pushState(null, "", qs ? `/admin/users?${qs}` : "/admin/users");
        void loadUsers();
      });
    }
  
    byId<HTMLFormElement>("usersFilterForm")?.addEventListener("submit", (e: SubmitEvent) => {
      e.preventDefault();
      const params: URLSearchParams = new URLSearchParams();
      const s: string = searchInput?.value.trim() ?? "";
      const p: string = planSelect?.value ?? "";
      if (s) params.set("search", s);
      if (p) params.set("plan", p);
      const qs: string = params.toString();
      window.history.pushState(null, "", qs ? `/admin/users?${qs}` : "/admin/users");
      void loadUsers();
    });
  
    window.addEventListener("popstate", () => {
      const s: UsersState = readStateFromUrl();
      if (searchInput) searchInput.value = s.search;
      if (planSelect) planSelect.value = s.plan;
      void loadUsers();
    });
  
    setVisibleById("adminLoading", false);
    setVisibleById("adminContent", true);
    await loadUsers();
  }
  return cleanupAdmin;
}
