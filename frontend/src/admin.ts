/**
 * Back-office (/admin) : thème, barre latérale, déconnexion, toasts,
 * aperçus d'image des formulaires d'ajout, onglets des paramètres,
 * menus de changement de plan des utilisateurs et compteur premium.
 * Regroupe l'ancien script inline de admin/base.html et ceux des pages
 * d'administration (add_movie, add_track, settings, users).
 */

import { apiUrl, getCsrfToken } from "./api";
import { byId } from "./dom";
import { spaNavigate, spaReload } from "./nav";
import { disconnectNotifications } from "./notifications";
import { refreshSession } from "./shell";

type AdminToastType = "success" | "error" | "warning" | "info";

const ADMIN_TOAST_COLORS: Record<AdminToastType, string> = {
  success: "var(--success)",
  error: "var(--danger)",
  warning: "var(--warning)",
  info: "var(--primary-light)",
};

const ADMIN_TOAST_ICONS: Record<AdminToastType, string> = {
  success: "fa-check-circle",
  error: "fa-times-circle",
  warning: "fa-exclamation-triangle",
  info: "fa-info-circle",
};

// ---------------------------------------------------------------- thème

function initAdminTheme(): void {
  const savedTheme: string = localStorage.getItem("sv_theme") || "dark";
  document.documentElement.setAttribute("data-theme", savedTheme);
  const icon: HTMLElement | null = byId("themeIcon");
  if (icon) icon.className = savedTheme === "dark" ? "fas fa-sun" : "fas fa-moon";
}

function toggleAdminTheme(): void {
  const current: string | null = document.documentElement.getAttribute("data-theme");
  const next: string = current === "dark" ? "light" : "dark";
  document.documentElement.setAttribute("data-theme", next);
  localStorage.setItem("sv_theme", next);
  const icon: HTMLElement | null = byId("themeIcon");
  if (icon) icon.className = next === "dark" ? "fas fa-sun" : "fas fa-moon";
}

// ---------------------------------------------------------------- barre latérale

function toggleSidebar(): void {
  const sidebar: HTMLElement | null = byId("adminSidebar");
  const overlay: HTMLElement | null = byId("sidebarOverlay");
  if (!sidebar || !overlay) return;
  const isOpen: boolean = sidebar.classList.contains("open");
  sidebar.classList.toggle("open");
  overlay.style.display = isOpen ? "none" : "block";
}

// ---------------------------------------------------------------- déconnexion

async function adminLogout(): Promise<void> {
  try {
    await fetch(apiUrl("/auth/api/logout"), {
      method: "POST",
      headers: { "X-CSRFToken": getCsrfToken(), "Content-Type": "application/json" },
      credentials: "include",
    });
  } catch {
    /* déconnexion forcée côté client */
  }
  await refreshSession();
  disconnectNotifications();
  spaNavigate("/auth/login");
}

// ---------------------------------------------------------------- toasts

function adminToast(msg: string, type: AdminToastType = "info"): void {
  let c: HTMLElement | null = byId("adminToastContainer");
  if (!c) {
    c = document.createElement("div");
    c.id = "adminToastContainer";
    c.style.cssText =
      "position:fixed;top:74px;right:20px;z-index:9999;display:flex;flex-direction:column;gap:8px;pointer-events:none;";
    document.body.appendChild(c);
  }
  const t: HTMLDivElement = document.createElement("div");
  t.style.cssText = `background:var(--bg-card);border:1px solid var(--border);border-left:3px solid ${ADMIN_TOAST_COLORS[type]};border-radius:var(--radius);padding:12px 16px;font-size:0.85rem;max-width:320px;pointer-events:all;display:flex;align-items:center;gap:10px;box-shadow:var(--shadow);animation:toastIn 0.3s ease;`;
  const _i: HTMLElement = document.createElement("i");
  _i.className = `fas ${ADMIN_TOAST_ICONS[type] || ADMIN_TOAST_ICONS.info}`;
  _i.style.color = ADMIN_TOAST_COLORS[type] || ADMIN_TOAST_COLORS.info;
  const _s: HTMLSpanElement = document.createElement("span");
  _s.textContent = msg; // textContent : aucun HTML injecté possible
  t.append(_i, _s);
  c.appendChild(t);
  setTimeout(() => {
    t.style.opacity = "0";
    t.style.transform = "translateX(20px)";
    setTimeout(() => t.remove(), 300);
  }, 4000);
}

function asAdminToastType(value: string | undefined): AdminToastType {
  return value === "success" || value === "error" || value === "warning" || value === "info"
    ? value
    : "info";
}

function bindToastButtons(): void {
  document.querySelectorAll<HTMLElement>("[data-toast]").forEach((btn: HTMLElement) => {
    btn.addEventListener("click", () => {
      adminToast(btn.dataset.toast ?? "", asAdminToastType(btn.dataset.toastType));
    });
  });

  document.querySelectorAll<HTMLElement>("[data-confirm-action]").forEach((btn: HTMLElement) => {
    btn.addEventListener("click", () => {
      confirmDelete(btn.dataset.confirmAction, () => {
        adminToast(btn.dataset.successMessage ?? "", asAdminToastType(btn.dataset.successType));
      });
    });
  });
}

function confirmDelete(msg: string | undefined, onConfirm: () => void): void {
  if (confirm(msg || "Confirmer la suppression ?")) onConfirm();
}

// ---------------------------------------------------------------- formulaires

function bindConfirmForms(): void {
  document.querySelectorAll<HTMLFormElement>("form[data-confirm]").forEach((form: HTMLFormElement) => {
    form.addEventListener("submit", (e: SubmitEvent) => {
      if (!confirm(form.dataset.confirm ?? "")) e.preventDefault();
    });
  });

  document.querySelectorAll<HTMLSelectElement>("[data-auto-submit]").forEach((select: HTMLSelectElement) => {
    select.addEventListener("change", () => {
      select.form?.submit();
    });
  });
}

// ---------------------------------------------------------------- aperçus d'image

function previewImage(input: HTMLInputElement, boxId: string): void {
  const file: File | undefined = input.files?.[0];
  if (!file) return;
  const reader: FileReader = new FileReader();
  reader.onload = (): void => {
    const box: HTMLElement | null = byId(boxId);
    if (!box || typeof reader.result !== "string") return;
    box.textContent = "";
    const img: HTMLImageElement = document.createElement("img");
    img.src = reader.result;
    img.style.cssText = "width:100%;height:100%;object-fit:cover;";
    box.appendChild(img);
  };
  reader.readAsDataURL(file);
}

function showDuration(s: string): void {
  const hint: HTMLElement | null = byId("durationHint");
  if (!hint) return;
  if (!s) {
    hint.textContent = "—";
    return;
  }
  const total: number = Number(s);
  const m: number = Math.floor(total / 60);
  const sec: number = total % 60;
  hint.textContent = `${m}:${String(sec).padStart(2, "0")}`;
}

function bindPreviewInputs(): void {
  const posterInput: HTMLInputElement | null = document.querySelector<HTMLInputElement>(
    'input[name="poster"]',
  );
  posterInput?.addEventListener("change", () => previewImage(posterInput, "posterPreview"));

  const coverInput: HTMLInputElement | null = document.querySelector<HTMLInputElement>(
    'input[name="cover"]',
  );
  coverInput?.addEventListener("change", () => previewImage(coverInput, "coverPreview"));

  const durationInput: HTMLInputElement | null = document.querySelector<HTMLInputElement>(
    'input[name="duration"]',
  );
  durationInput?.addEventListener("input", () => showDuration(durationInput.value));

  document.querySelectorAll<HTMLElement>(".genre-pill").forEach((label: HTMLElement) => {
    label.addEventListener("mouseover", () => {
      label.style.borderColor = "var(--primary)";
    });
    label.addEventListener("mouseout", () => {
      label.style.borderColor = "var(--border)";
    });
  });

  document.querySelectorAll<HTMLElement>(".chart-bar-v").forEach((bar: HTMLElement) => {
    bar.addEventListener("mouseover", () => {
      bar.style.background = "var(--primary)";
    });
    bar.addEventListener("mouseout", () => {
      bar.style.background = "rgba(124,92,252,0.3)";
    });
  });
}

// ---------------------------------------------------------------- onglets paramètres

function switchSettingsTab(name: string, btn: HTMLElement): void {
  document.querySelectorAll<HTMLElement>('[id^="settings-"]').forEach((t: HTMLElement) => {
    t.style.display = "none";
  });
  const panel: HTMLElement | null = byId(`settings-${name}`);
  if (panel) panel.style.display = "block";
  document.querySelectorAll(".tab").forEach((t: Element) => t.classList.remove("active"));
  btn.classList.add("active");
}

function bindSettingsTabs(): void {
  document.querySelectorAll<HTMLElement>("[data-settings-tab]").forEach((btn: HTMLElement) => {
    btn.addEventListener("click", () => {
      switchSettingsTab(btn.dataset.settingsTab ?? "", btn);
    });
  });
}

// ---------------------------------------------------------------- utilisateurs : plans

function hideAllPlanMenus(): void {
  document.querySelectorAll<HTMLElement>('[id^="plan-menu-"]').forEach((m: HTMLElement) => {
    m.style.display = "none";
  });
}

function togglePlanMenu(id: string): void {
  const menu: HTMLElement | null = byId(`plan-menu-${id}`);
  if (!menu) return;
  const isOpen: boolean = menu.style.display === "block";
  hideAllPlanMenus();
  menu.style.display = isOpen ? "none" : "block";
}

async function changePlan(userId: string, plan: string, signal?: AbortSignal): Promise<void> {
  hideAllPlanMenus();
  try {
    const r: Response = await fetch(apiUrl(`/admin/users/${userId}/change-plan`), {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-CSRFToken": getCsrfToken() },
      credentials: "include",
      body: JSON.stringify({ plan }),
    });
    if (r.ok) {
      adminToast(`Plan changé: ${plan}`, "success");
      setTimeout(() => {
        if (!signal?.aborted) spaReload();
      }, 800);
    } else adminToast("Erreur", "error");
  } catch {
    adminToast("Erreur réseau", "error");
  }
}

function bindPlanMenus(signal?: AbortSignal): () => void {
  document.querySelectorAll<HTMLElement>("[data-plan-menu-user]").forEach((btn: HTMLElement) => {
    btn.addEventListener("click", () => {
      togglePlanMenu(btn.dataset.planMenuUser ?? "");
    });
  });

  document.querySelectorAll<HTMLElement>("[data-change-plan-user]").forEach((btn: HTMLElement) => {
    btn.addEventListener("click", () => {
      void changePlan(btn.dataset.changePlanUser ?? "", btn.dataset.changePlanValue ?? "", signal);
    });
    btn.addEventListener("mouseover", () => {
      btn.style.background = "var(--bg-elevated)";
    });
    btn.addEventListener("mouseout", () => {
      btn.style.background = "none";
    });
  });

  const onDocumentClick = (e: MouseEvent): void => {
    if (e.target instanceof Element && !e.target.closest(".plan-dropdown")) {
      hideAllPlanMenus();
    }
  };
  document.addEventListener("click", onDocumentClick);
  return () => document.removeEventListener("click", onDocumentClick);
}

// ---------------------------------------------------------------- compteur sidebar

function loadSidebarPremiumCount(signal?: AbortSignal): void {
  fetch(apiUrl("/api/users/count"), { credentials: "include", signal })
    .then((r: Response) => (r.ok ? r.json() : null) as Promise<unknown>)
    .then((d: unknown) => {
      if (typeof d === "object" && d !== null && "premium_count" in d) {
        const count: unknown = (d as { premium_count?: unknown }).premium_count;
        const el: HTMLElement | null = byId("sidebarPremiumCount");
        if (el && count) el.textContent = String(count);
      }
    })
    .catch(() => undefined);
}

// ---------------------------------------------------------------- initialisation

/**
 * Initialise le chrome admin de la page montée en SPA.
 * Retourne une fonction de nettoyage (écouteurs document).
 */
export function initAdminPage(signal?: AbortSignal): () => void {
  initAdminTheme();

  byId("sidebarToggle")?.addEventListener("click", toggleSidebar);
  window.addEventListener("resize", () => {
    if (window.innerWidth > 768) {
      byId("adminSidebar")?.classList.remove("open");
      const ov: HTMLElement | null = byId("sidebarOverlay");
      if (ov) ov.style.display = "none";
    }
  }, { signal });
  byId("sidebarOverlay")?.addEventListener("click", toggleSidebar);

  document.querySelector("[data-admin-theme]")?.addEventListener("click", toggleAdminTheme);

  document.querySelector("[data-admin-logout]")?.addEventListener("click", () => {
    void adminLogout();
  });

  bindToastButtons();
  bindConfirmForms();
  bindPreviewInputs();
  bindSettingsTabs();
  const unbindPlanMenus: () => void = bindPlanMenus(signal);
  loadSidebarPremiumCount(signal);

  return unbindPlanMenus;
}
