import { apiUrl } from "./api";
/**
 * Bootstrap commun des pages frontend statiques (Vite multi-pages).
 *
 * Remplace les valeurs autrefois injectées par Jinja :
 * - `GET /api/csrf` remplit `data-csrf-token` / `data-stripe-key` du <body>
 *   et le pied de page (année, nom d'application) ;
 * - `GET /auth/api/me` remplit `data-is-authenticated` / `data-is-premium` /
 *   `data-user-id` et bascule la navbar connecté/visiteur.
 *
 * Les modules partagés (app.ts, admin.ts) lisent ensuite ces `data-*`
 * exactement comme ils le faisaient avec le rendu Jinja.
 */

import type { CsrfConfigResponse, MeResponse, UserPrivate } from "./types/api";

export function setTextById(id: string, text: string): void {
  const el: HTMLElement | null = document.getElementById(id);
  if (el) el.textContent = text;
}

export function setVisibleById(id: string, visible: boolean): void {
  const el: HTMLElement | null = document.getElementById(id);
  if (el) el.style.display = visible ? "" : "none";
}

/** Onglet actif de la navigation publique selon l'URL courante. */
function applyActiveNav(): void {
  const path: string = window.location.pathname;
  document.querySelectorAll<HTMLElement>("[data-nav-link]").forEach((el: HTMLElement) => {
    const key: string | undefined = el.dataset.navLink;
    const active: boolean =
      key === "home"
        ? path === "/" || path === "/index.html"
        : key === "movies"
          ? path.startsWith("/movies")
          : key === "music"
            ? path.startsWith("/music")
            : false;
    el.classList.toggle("active", active);
  });
}

/** Onglet actif de la sidebar admin selon l'URL courante. */
function applyActiveAdminNav(): void {
  const path: string = window.location.pathname;
  document.querySelectorAll<HTMLElement>("[data-admin-nav]").forEach((el: HTMLElement) => {
    const key: string | undefined = el.dataset.adminNav;
    const active: boolean =
      key === "dashboard"
        ? path === "/admin" || path === "/admin/" || path.endsWith("/admin/dashboard.html")
        : key === "movies"
          ? path.startsWith("/admin/movies")
          : key === "music"
            ? path.startsWith("/admin/music")
            : key === "users"
              ? path.startsWith("/admin/users")
              : key === "stats"
                ? path.startsWith("/admin/stats")
                : key === "settings"
                  ? path.startsWith("/admin/settings")
                  : false;
    el.classList.toggle("active", active);
  });
}

/** Bascule les branches connecté/visiteur de la navbar publique. */
export function applyAuthenticatedHeader(username: string, isPremium: boolean): void {
  setVisibleById("navProfileLink", true);
  setVisibleById("logoutBtn", true);
  setVisibleById("navLoginLink", false);
  setVisibleById("navSignupLink", false);
  setVisibleById("mobileProfileLink", true);
  setVisibleById("logoutBtnMobile", true);
  setVisibleById("mobileLoginLink", false);
  setVisibleById("mobileSignupLink", false);
  setTextById("navUsername", username);
  setTextById("mobileUsername", username);
  // Bannière pub des pages publiques : affichée sauf premium (condition Jinja)
  setVisibleById("adBanner", !isPremium);
}

let shellConfigPromise: Promise<void> | null = null;
let currentUserPromise: Promise<UserPrivate | null> | null = null;

async function loadShellConfigOnce(): Promise<void> {
  try {
    const response: Response = await fetch(apiUrl("/api/csrf"), { credentials: "include" });
    if (response.ok) {
      const cfg: CsrfConfigResponse = (await response.json()) as CsrfConfigResponse;
      const body: HTMLElement | null = document.body;
      if (body) {
        body.dataset.csrfToken = cfg.csrf_token;
        body.dataset.stripeKey = cfg.stripe_key;
      }
      setTextById("currentYear", String(cfg.current_year));
      setTextById("appName", cfg.app_name);
    }
  } catch {
    /* les appels API de la page afficheront l'erreur */
  }
}

/** Configuration CSRF… chargée une seule fois (cache SPA), sauf refresh explicite. */
export function loadShellConfig(): Promise<void> {
  shellConfigPromise ??= loadShellConfigOnce();
  return shellConfigPromise;
}

/** Utilisateur courant via session/JWT cookie, ou null si visiteur (401). Mis en cache. */
export function loadCurrentUser(): Promise<UserPrivate | null> {
  currentUserPromise ??= loadCurrentUserOnce();
  return currentUserPromise;
}

async function loadCurrentUserOnce(): Promise<UserPrivate | null> {
  try {
    const response: Response = await fetch(apiUrl("/auth/api/me"), { credentials: "include" });
    if (!response.ok) return null;
    const data: MeResponse = (await response.json()) as MeResponse;
    const body: HTMLElement | null = document.body;
    if (body) {
      body.dataset.isAuthenticated = "true";
      body.dataset.isPremium = data.user.is_premium ? "true" : "false";
      body.dataset.userId = String(data.user.id);
    }
    applyAuthenticatedHeader(data.user.username, data.user.is_premium);
    return data.user;
  } catch {
    return null;
  }
}

/**
 * Force le rechargement CSRF + /auth/api/me (après connexion,
 * déconnexion ou expiration de session), puis ré-applique l'en-tête.
 */
export async function refreshSession(): Promise<UserPrivate | null> {
  shellConfigPromise = null;
  currentUserPromise = null;
  return loadPublicShell();
}

/** Garde des pages connectées (équivalent `@login_required` côté client). */
export async function requireUser(): Promise<UserPrivate | null> {
  const user: UserPrivate | null = await loadCurrentUser();
  if (!user) window.location.replace("/auth/login");
  return user;
}

/**
 * Garde des pages admin : visiteur → /auth/login, non-admin → /,
 * comme le `before_request` de admin.py. L'autorisation réelle reste
 * vérifiée côté serveur sur chaque appel API (@admin_required).
 */
export async function loadAdminShell(): Promise<UserPrivate | null> {
  await loadShellConfig();
  const user: UserPrivate | null = await loadCurrentUser();
  if (!user) {
    window.location.replace("/auth/login");
    return null;
  }
  if (!user.is_admin) {
    window.location.replace("/");
    return null;
  }
  setTextById("adminUsername", user.username);
  setTextById("adminUserInitial", user.username.charAt(0).toUpperCase());
  applyActiveAdminNav();
  return user;
}

/** À appeler au démarrage de chaque page publique statique. */
export async function loadPublicShell(): Promise<UserPrivate | null> {
  await loadShellConfig();
  applyActiveNav();
  // Équivalent des blocs `nav_class = scrolled` de ces templates Jinja.
  const path: string = window.location.pathname;
  if (path === "/music" || path === "/pricing" || path === "/auth/login" || path.startsWith("/auth/")) {
    document.getElementById("navbar")?.classList.add("scrolled");
  }
  return loadCurrentUser();
}
