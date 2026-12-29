/**
 * Point d'entrée du bundle public (remplace static/js/app.js).
 * Initialise les modules dans le même ordre que l'ancien script,
 * puis les liaisons propres aux pages (script inline historiques).
 */

import { initLogout, initPricingPage } from "./account";
import { initLiveChatPage } from "./chat";
import { byId, getAppConfig } from "./dom";
import { initLoginPage } from "./login";
import { hasCurrentTrack, initDownloadButtons, initMiniPlayer, initMusicCards, initMusicPage, togglePlayback } from "./music";
import { closeNotificationDropdown, connectNotificationSSE, initNotifications } from "./notifications";
import { initPlayerPage, initVideoQualitySelector } from "./player";
import { initProfilePage } from "./profile";
import { bindMovieCards, loadRecommendations } from "./recommendations";
import { initMoviesFilters, initSearch } from "./search";
import { flipTheme, initTheme, initThemeToggle } from "./theme";
import {
  initLazyLoad,
  initMobileMenu,
  initNavbarScroll,
  initScrollAnimations,
  initToastDismiss,
} from "./ui";

function initKeyboardShortcuts(): void {
  document.addEventListener("keydown", (e: KeyboardEvent) => {
    const active: HTMLElement | null = document.activeElement as HTMLElement | null;
    const tag: string = active?.tagName ?? "";
    if (["INPUT", "TEXTAREA", "SELECT"].includes(tag)) return;

    if (e.code === "Space" && hasCurrentTrack()) {
      e.preventDefault();
      togglePlayback();
    }

    if (e.code === "Escape") {
      document.querySelector(".modal-overlay")?.remove();
      closeNotificationDropdown();
    }

    if (e.ctrlKey && e.code === "KeyK") {
      e.preventDefault();
      const searchInput: HTMLInputElement | null = byId<HTMLInputElement>("searchInput");
      if (searchInput) {
        searchInput.focus();
        searchInput.select();
      }
    }

    if (e.code === "KeyD" && e.altKey) {
      flipTheme(false);
    }
  });
}

let spaMode = false;
let globalShellInitialized = false;

/** Active le mode SPA : le DOMContentLoaded historique ne doit pas réinitialiser les pages. */
export function setSpaMode(): void {
  spaMode = true;
}

/**
 * Initialisations du shell persistant (navbar, thème, recherche,
 * mini-lecteur, notifications, déconnexion…) — une seule fois au
 * démarrage, en SPA comme en multi-pages.
 */
export function initGlobalShell(): void {
  if (globalShellInitialized) return;
  globalShellInitialized = true;
  initTheme();
  initNavbarScroll();
  initMobileMenu();
  initSearch();
  initMiniPlayer();
  initDownloadButtons();
  initLogout();
  initScrollAnimations();
  initThemeToggle();
  initNotifications();
  initKeyboardShortcuts();
  initLazyLoad();
  initToastDismiss();
  if (getAppConfig().isAuthenticated) {
    connectNotificationSSE();
  }
}

function init(): void {
  initGlobalShell();
  initMusicCards();
  initVideoQualitySelector();
  bindMovieCards();
  initLoginPage();
  initPlayerPage();
  initProfilePage();
  // Page /movies migrée en statique (data-movies-static) : ses filtres sont
  // relancés en TypeScript sans rechargement par movies-page.ts plutôt que
  // par la navigation historique ci-dessous (pages Jinja inchangées).
  if (document.body?.dataset.moviesStatic !== "true") {
    initMoviesFilters();
  }
  initMusicPage();
  initPricingPage();

  if (getAppConfig().isAuthenticated) {
    void loadRecommendations();
  }

  initLiveChatPage();
}

document.addEventListener("DOMContentLoaded", () => {
  if (!spaMode) init();
});

// ========== CONSOLE BRANDING ==========
console.log("%c🎬 StreamVault v2.0", "font-size:20px;font-weight:800;color:#7c5cfc;");
console.log("%c⌨️  Ctrl+K = Recherche | Alt+D = Thème | Espace = Play/Pause", "color:#6060a0;font-size:12px;");
