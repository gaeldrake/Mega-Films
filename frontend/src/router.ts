/**
 * Routeur SPA (History API) : aucune page migrée ne recharge le
 * document — la barre de navigation, le pied de page et le
 * mini-lecteur restent montés, la musique continue.
 *
 * - liens internes interceptés → `pushState` + rendu de la page
 *   chargée paresseusement via `import()` ;
 * - routes pas encore migrées (anciennes pages multi-pages) →
 *   chargement complet temporaire (`location.assign`), le temps
 *   de leur conversion une par une ;
 * - URL inconnue → page 404 du routeur ;
 * - à chaque navigation : abort des requêtes en cours
 *   (`AbortController`), nettoyage de la page précédente
 *   (écouteurs/timers/SSE propres à la page), démontage du DOM.
 */

import { byId } from "./dom";
import { SPA_NAVIGATE_EVENT, type SpaNavigateDetail } from "./nav";
import { loadCurrentUser } from "./shell";
import type { UserPrivate } from "./types/api";

export interface PageContext {
  root: HTMLElement;
  signal: AbortSignal;
  user: UserPrivate | null;
  params: URLSearchParams;
}

export interface PageModule {
  mount(ctx: PageContext): Promise<(() => void) | void>;
}

type PageLoader = () => Promise<PageModule>;

const ROUTES: readonly (readonly [RegExp, PageLoader])[] = [
  [/^\/$/, (): Promise<PageModule> => import("./pages/home") as Promise<PageModule>],
];

const notFoundLoader: PageLoader = (): Promise<PageModule> =>
  import("./pages/not-found") as Promise<PageModule>;

/** Pages pas encore converties en SPA : rechargement complet temporaire. */
const LEGACY_EXACT: ReadonlySet<string> = new Set([
  "/movies",
  "/music",
  "/pricing",
  "/profile",
  "/auth/login",
  "/admin",
  "/admin/movies",
  "/admin/movies/add",
  "/admin/music",
  "/admin/music/add",
  "/admin/users",
  "/admin/stats",
  "/admin/settings",
]);

function isLegacyPath(pathname: string): boolean {
  return (
    LEGACY_EXACT.has(pathname) ||
    pathname.startsWith("/admin") ||
    pathname.startsWith("/movie/") ||
    pathname.startsWith("/auth/reset-password/") ||
    pathname.startsWith("/auth/verify/")
  );
}

let cleanupPage: (() => void) | undefined;
let pageController: AbortController | null = null;
let navigationSeq = 0;

async function render(url: URL): Promise<void> {
  const seq: number = ++navigationSeq;
  pageController?.abort();
  cleanupPage?.();
  cleanupPage = undefined;

  if (isLegacyPath(url.pathname)) {
    window.location.assign(url.pathname + url.search);
    return;
  }

  const root: HTMLElement | null = byId("app");
  if (!root) return;

  const controller: AbortController = new AbortController();
  pageController = controller;

  const matched: readonly [RegExp, PageLoader] | undefined = ROUTES.find(
    ([pattern]: readonly [RegExp, PageLoader]) => pattern.test(url.pathname),
  );
  const loader: PageLoader = matched ? matched[1] : notFoundLoader;

  const user: UserPrivate | null = await loadCurrentUser();
  if (seq !== navigationSeq || controller.signal.aborted) return;

  let pageModule: PageModule;
  try {
    pageModule = await loader();
  } catch {
    return;
  }
  if (seq !== navigationSeq || controller.signal.aborted) return;

  root.innerHTML = "";
  const cleanup: (() => void) | void = await pageModule.mount({
    root,
    signal: controller.signal,
    user,
    params: url.searchParams,
  });
  if (seq !== navigationSeq) {
    if (typeof cleanup === "function") cleanup();
    return;
  }
  cleanupPage = typeof cleanup === "function" ? cleanup : undefined;
}

/** Navigation interne sans rechargement (pushState + rendu). */
export function navigate(path: string): void {
  const url: URL = new URL(path, window.location.origin);
  window.history.pushState(null, "", url.pathname + url.search);
  void render(url);
  window.scrollTo(0, 0);
}

function interceptLinkClick(event: MouseEvent): void {
  if (
    event.defaultPrevented ||
    event.button !== 0 ||
    event.metaKey ||
    event.ctrlKey ||
    event.shiftKey ||
    event.altKey
  ) {
    return;
  }
  const target: Element | null = event.target instanceof Element ? event.target : null;
  const anchor: HTMLAnchorElement | null =
    target?.closest<HTMLAnchorElement>("a[href]") ?? null;
  if (!anchor || anchor.target === "_blank" || anchor.hasAttribute("download")) return;
  const href: string | null = anchor.getAttribute("href");
  if (!href || href.startsWith("#")) return;

  let url: URL;
  try {
    url = new URL(href, window.location.origin);
  } catch {
    return;
  }
  if (url.origin !== window.location.origin) return;
  const lastSegment: string = url.pathname.slice(url.pathname.lastIndexOf("/") + 1);
  if (lastSegment.includes(".")) return; // asset/fichier : comportement navigateur

  event.preventDefault();
  navigate(url.pathname + url.search);
}

/** Démarre le routeur : interceptions, popstate, premier rendu. */
export function startRouter(): void {
  document.addEventListener("click", interceptLinkClick);
  window.addEventListener(SPA_NAVIGATE_EVENT, ((event: Event) => {
    const detail: SpaNavigateDetail = (event as CustomEvent<SpaNavigateDetail>).detail;
    event.preventDefault();
    navigate(detail.path);
  }) as EventListener);
  window.addEventListener("popstate", () => {
    void render(new URL(window.location.href));
  });
  void render(new URL(window.location.href));
}
