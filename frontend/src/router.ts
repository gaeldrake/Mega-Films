/**
 * Routeur SPA (History API) : aucune page ne recharge le document —
 * la barre de navigation, le pied de page et le mini-lecteur restent
 * montés, la musique continue pendant la navigation.
 *
 * - liens internes interceptés → `pushState` + rendu de la page
 *   chargée paresseusement via `import()` (admin compris) ;
 * - accès direct à une URL et boutons précédent/suivant : le repli
 *   de l'hébergeur sert `index.html`, ce routeur rend alors la page
 *   correspondant à l'URL ;
 * - URL inconnue → page 404 du routeur (sans rechargement) ;
 * - à chaque navigation : abort des requêtes en cours
 *   (`AbortController`), nettoyage de la page précédente (écouteurs,
 *   timers, flux SSE propres à la page), démontage du DOM ;
 * - seule exception au « sans rechargement » : la redirection vers
 *   le paiement Stripe (URL externe, hors routeur).
 */

import { byId } from "./dom";
import { SPA_NAVIGATE_EVENT, SPA_RELOAD_EVENT, type SpaNavigateDetail } from "./nav";
import { closeMovieModal, isMovieModalOpen, matchTitleSlug, openMovieModal } from "./movie-modal";
import { applyPublicChrome, loadCurrentUser } from "./shell";
import { initScrollAnimations } from "./ui";
import type { UserPrivate } from "./types/api";

export interface PageContext {
  root: HTMLElement;
  signal: AbortSignal;
  user: UserPrivate | null;
  params: URLSearchParams;
  /** Chemin courant (ex. `/movie/<slug>`, `/auth/reset-password/<token>`). */
  path: string;
}

export interface PageModule {
  mount(ctx: PageContext): Promise<(() => void) | void>;
}

type PageLoader = () => Promise<PageModule>;

interface Route {
  pattern: RegExp;
  loader: PageLoader;
  admin?: boolean;
}

const ROUTES: readonly Route[] = [
  { pattern: /^\/$/, loader: (): Promise<PageModule> => import("./pages/home") as Promise<PageModule> },
  { pattern: /^\/movies$/, loader: (): Promise<PageModule> => import("./pages/movies") as Promise<PageModule> },
  { pattern: /^\/music$/, loader: (): Promise<PageModule> => import("./pages/music") as Promise<PageModule> },
  { pattern: /^\/pricing$/, loader: (): Promise<PageModule> => import("./pages/pricing") as Promise<PageModule> },
  { pattern: /^\/profile$/, loader: (): Promise<PageModule> => import("./pages/profile") as Promise<PageModule> },
  { pattern: /^\/profiles$/, loader: (): Promise<PageModule> => import("./pages/profiles") as Promise<PageModule> },
  { pattern: /^\/auth\/login$/, loader: (): Promise<PageModule> => import("./pages/login") as Promise<PageModule> },
  {
    pattern: /^\/auth\/reset-password\/[^/]+$/,
    loader: (): Promise<PageModule> => import("./pages/reset-password") as Promise<PageModule>,
  },
  {
    pattern: /^\/auth\/verify\/[^/]+$/,
    loader: (): Promise<PageModule> => import("./pages/verify-email") as Promise<PageModule>,
  },
  { pattern: /^\/movie\/[^/]+$/, loader: (): Promise<PageModule> => import("./pages/player") as Promise<PageModule> },
  // Fenêtre « Plus d'infos » : pas une page — render() monte l'accueil
  // dessous lors d'un accès direct, puis ouvre la modale par-dessus.
  { pattern: /^\/title\/[^/]+$/, loader: (): Promise<PageModule> => import("./pages/home") as Promise<PageModule> },
  { pattern: /^\/my-list$/, loader: (): Promise<PageModule> => import("./pages/mylist") as Promise<PageModule> },
  {
    pattern: /^\/admin\/?$/,
    admin: true,
    loader: (): Promise<PageModule> => import("./pages/admin-dashboard") as Promise<PageModule>,
  },
  {
    pattern: /^\/admin\/movies\/add$/,
    admin: true,
    loader: (): Promise<PageModule> => import("./pages/admin-add-movie") as Promise<PageModule>,
  },
  {
    pattern: /^\/admin\/movies$/,
    admin: true,
    loader: (): Promise<PageModule> => import("./pages/admin-movies") as Promise<PageModule>,
  },
  {
    pattern: /^\/admin\/music\/add$/,
    admin: true,
    loader: (): Promise<PageModule> => import("./pages/admin-add-track") as Promise<PageModule>,
  },
  {
    pattern: /^\/admin\/music$/,
    admin: true,
    loader: (): Promise<PageModule> => import("./pages/admin-music") as Promise<PageModule>,
  },
  {
    pattern: /^\/admin\/users$/,
    admin: true,
    loader: (): Promise<PageModule> => import("./pages/admin-users") as Promise<PageModule>,
  },
  {
    pattern: /^\/admin\/stats$/,
    admin: true,
    loader: (): Promise<PageModule> => import("./pages/admin-stats") as Promise<PageModule>,
  },
  {
    pattern: /^\/admin\/settings$/,
    admin: true,
    loader: (): Promise<PageModule> => import("./pages/admin-settings") as Promise<PageModule>,
  },
];

const notFoundLoader: PageLoader = (): Promise<PageModule> =>
  import("./pages/not-found") as Promise<PageModule>;

let cleanupPage: (() => void) | undefined;
let pageController: AbortController | null = null;
let navigationSeq = 0;
/** Chemin de la page réellement montée (l'accueil sous la fenêtre
 *  « Plus d'infos » en accès direct) — "" avant le premier rendu. */
let mountedPathname = "";
/** Dernier utilisateur résolu, pour l'état connecté de la fenêtre. */
let currentUser: UserPrivate | null = null;

/** `/index.html` et les `/` finaux pointent sur les mêmes pages. */
function normalizePathname(pathname: string): string {
  if (pathname === "/index.html") return "/";
  return pathname.length > 1 ? pathname.replace(/\/$/, "") : pathname;
}

function closeMobileMenu(): void {
  document.body.style.overflow = "";
  document.getElementById("navMenu")?.classList.remove("open");
  document.getElementById("navOverlay")?.classList.remove("open");
  document.getElementById("hamburger")?.classList.remove("active");
}

async function render(url: URL): Promise<void> {
  const seq: number = ++navigationSeq;
  pageController?.abort();
  cleanupPage?.();
  cleanupPage = undefined;
  closeMovieModal();

  const root: HTMLElement | null = byId("app");
  if (!root) return;

  const controller: AbortController = new AbortController();
  pageController = controller;

  const pathname: string = normalizePathname(url.pathname);
  // `/title/<slug>` n'est pas une page : l'accueil est monté dessous,
  // la fenêtre « Plus d'infos » s'ouvre ensuite par-dessus (accès direct).
  const titleSlug: string | null = matchTitleSlug(pathname);
  const pagePath: string = titleSlug ? "/" : pathname;
  const matched: Route | undefined = ROUTES.find((route: Route) => route.pattern.test(pagePath));
  const loader: PageLoader = matched ? matched.loader : notFoundLoader;

  // Chrome : l'admin masque la navigation publique (voir styles.css →
  // body.spa-admin), les autres pages la réaffichent et actualisent
  // l'onglet actif + l'opacité de la navbar selon l'URL.
  document.body.classList.toggle("spa-admin", matched?.admin === true);
  if (matched?.admin !== true) applyPublicChrome();
  closeMobileMenu();

  const user: UserPrivate | null = await loadCurrentUser();
  currentUser = user;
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
    path: pathname,
  });
  if (seq !== navigationSeq) {
    if (typeof cleanup === "function") cleanup();
    return;
  }
  cleanupPage = typeof cleanup === "function" ? cleanup : undefined;
  mountedPathname = pagePath;
  if (titleSlug) openMovieModal(titleSlug, { deepLink: true, loggedIn: !!user });
  initScrollAnimations();
}

/** Navigation interne sans rechargement (pushState + rendu). */
export function navigate(path: string): void {
  const url: URL = new URL(path, window.location.origin);
  const slug: string | null = matchTitleSlug(normalizePathname(url.pathname));
  if (slug && mountedPathname !== "") {
    // Fenêtre « Plus d'infos » : la page dessous reste montée (défilement
    // conservé), seule l'URL change. render() ne prend pas la main.
    if (url.pathname + url.search !== window.location.pathname + window.location.search) {
      window.history.pushState(null, "", url.pathname + url.search);
    }
    openMovieModal(slug, { deepLink: false, loggedIn: !!currentUser });
    return;
  }
  if (isMovieModalOpen()) closeMovieModal();
  if (url.pathname + url.search !== window.location.pathname + window.location.search) {
    window.history.pushState(null, "", url.pathname + url.search);
  }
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
  window.addEventListener(SPA_RELOAD_EVENT, () => {
    void render(new URL(window.location.href));
  });
  window.addEventListener("popstate", () => {
    const url: URL = new URL(window.location.href);
    const slug: string | null = matchTitleSlug(normalizePathname(url.pathname));
    if (slug) {
      // Aller/retour entre titres : la fenêtre échange son contenu,
      // la page dessous n'est jamais remontée.
      if (mountedPathname !== "") {
        openMovieModal(slug, { deepLink: false, loggedIn: !!currentUser });
        return;
      }
      void render(url);
      return;
    }
    if (isMovieModalOpen()) {
      // Retour vers la page dessous : fermeture simple, défilement intact.
      closeMovieModal();
      return;
    }
    void render(url);
  });
  void render(new URL(window.location.href));
}
