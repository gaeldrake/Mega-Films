/**
 * Utilitaires DOM partagés.
 *
 * Les valeurs autrefois injectées par Jinja dans l'objet global
 * `APP_CONFIG` (script inline de base.html) transitent désormais par des
 * attributs `data-*` sur <body>, lus ici de façon typée.
 */

export interface AppConfig {
  isAuthenticated: boolean;
  isPremium: boolean;
  userId: number | null;
  csrfToken: string;
  stripeKey: string;
}

/** Lit la configuration applicative depuis les attributs `data-*` de <body>. */
export function getAppConfig(): AppConfig {
  const dataset: DOMStringMap | undefined = document.body?.dataset;
  const rawUserId: string | undefined = dataset?.userId;
  const parsedUserId: number = rawUserId ? Number.parseInt(rawUserId, 10) : Number.NaN;
  return {
    isAuthenticated: dataset?.isAuthenticated === "true",
    isPremium: dataset?.isPremium === "true",
    userId: Number.isNaN(parsedUserId) ? null : parsedUserId,
    csrfToken: dataset?.csrfToken ?? "",
    stripeKey: dataset?.stripeKey ?? "",
  };
}

/** Élément par identifiant, typé, ou null. */
export function byId<T extends HTMLElement>(id: string): T | null {
  return document.getElementById(id) as T | null;
}

// Échappe une valeur pour insertion texte ET attribut HTML (quotes incluses).
export function escapeHtml(text: unknown): string {
  if (text === null || text === undefined) return "";
  return String(text)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

// URL sûre pour un attribut src/href : seuls chemins relatifs et http(s) autorisés.
export function safeUrl(url: string | null | undefined): string {
  const value: string = escapeHtml(url || "");
  return /^(https?:\/\/|\/|data:image\/|#)/i.test(value) ? value : "#";
}
