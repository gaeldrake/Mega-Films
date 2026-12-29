/**
 * Initialisations du shell persistant de la SPA : navbar, thème,
 * recherche, mini-lecteur, notifications et déconnexion existent
 * une seule fois et ne sont jamais démontés. Les modules propres
 * aux pages (login, player, profile, chat…) sont chargés paresseusement
 * par le routeur avec leur page.
 */

import { initLogout, initPricingPage } from "./account";
import { byId, getAppConfig } from "./dom";
import { hasCurrentTrack, initDownloadButtons, initMiniPlayer, togglePlayback } from "./music";
import { closeNotificationDropdown, connectNotificationSSE, initNotifications } from "./notifications";
import { initSearch } from "./search";
import { flipTheme, initTheme, initThemeToggle } from "./theme";
import {
  initLazyLoad,
  initMobileMenu,
  initNavbarScroll,
  initScrollAnimations,
  initToastDismiss,
} from "./ui";

// Ré-exporté pour compatibilité des anciens points d'import.
export { initPricingPage };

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

let globalShellInitialized = false;

/**
 * Initialisations du shell persistant — une seule fois au démarrage.
 * Le raccourci Espace musique reste actif : le mini-lecteur n'est
 * jamais démonté pendant la navigation.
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

// ========== CONSOLE BRANDING ==========
console.log("%c🎬 StreamVault v2.0", "font-size:20px;font-weight:800;color:#7c5cfc;");
console.log("%c⌨️  Ctrl+K = Recherche | Alt+D = Thème | Espace = Play/Pause", "color:#6060a0;font-size:12px;");
