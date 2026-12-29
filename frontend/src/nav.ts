/**
 * Navigation SPA découplée : les modules d'affichage (cartes films…)
 * émettent un événement plutôt que de recharger la page. Sans
 * routeur SPA démarré (anciennes pages multi-pages), l'événement
 * n'est pas intercepté et la navigation retombe sur un chargement
 * complet, comme avant.
 */

export const SPA_NAVIGATE_EVENT = "spa:navigate";

export interface SpaNavigateDetail {
  path: string;
}

/** Navigue vers `path` sans rechargement si le routeur SPA est actif. */
export function spaNavigate(path: string): void {
  const dispatched: boolean = window.dispatchEvent(
    new CustomEvent<SpaNavigateDetail>(SPA_NAVIGATE_EVENT, {
      detail: { path },
      cancelable: true,
    }),
  );
  if (dispatched) {
    window.location.assign(path);
  }
}

export const SPA_RELOAD_EVENT = "spa:reload";

/** Remonte la page courante sans rechargement (équivalent SPA de location.reload). */
export function spaReload(): void {
  window.dispatchEvent(new Event(SPA_RELOAD_EVENT));
}
