/**
 * Thème sombre/clair du site public (persisté dans localStorage).
 */

import { showToast } from "./ui";

let currentTheme: string = localStorage.getItem("sv_theme") || "dark";

export function getTheme(): string {
  return currentTheme;
}

export function applyTheme(theme: string): void {
  document.documentElement.setAttribute("data-theme", theme);
  currentTheme = theme;
  localStorage.setItem("sv_theme", theme);

  const icon: HTMLElement | null = document.querySelector("#themeToggle i");
  if (icon) {
    icon.className = theme === "dark" ? "fas fa-sun" : "fas fa-moon";
  }
}

/** Applique le thème stocké — appelé en premier dans l'initialisation. */
export function initTheme(): void {
  applyTheme(currentTheme);
}

/**
 * Bascule dark/light. `notify` affiche le toast de confirmation
 * (bouton de la barre de navigation ; le raccourci Alt+D reste silencieux,
 * comme dans le code historique).
 */
export function flipTheme(notify: boolean): void {
  const next: string = currentTheme === "dark" ? "light" : "dark";
  applyTheme(next);
  if (notify) {
    showToast(next === "dark" ? "🌙 Mode sombre activé" : "☀️ Mode clair activé", "info");
  }
}

/** Injecte le bouton de bascule dans la barre de navigation. */
export function initThemeToggle(): void {
  const navActions: HTMLElement | null = document.querySelector(".nav-actions");
  if (!navActions) return;

  const btn: HTMLButtonElement = document.createElement("button");
  btn.id = "themeToggle";
  btn.className = "theme-toggle";
  btn.title = "Changer le thème";
  btn.innerHTML = `<i class="fas fa-${currentTheme === "dark" ? "sun" : "moon"}"></i>`;
  btn.addEventListener("click", () => flipTheme(true));

  navActions.insertBefore(btn, navActions.firstChild);
}
