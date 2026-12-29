/**
 * Client HTTP typé pour l'API StreamVault.
 *
 * Reprend le comportement de l'ancien objet global `API` de app.js :
 * en-tête `X-CSRFToken` (lu dans `data-csrf-token` sur <body>, injecté par
 * Jinja), `credentials: "include"` (backend sur un autre domaine), corps JSON, et erreur levée avec
 * le `message` renvoyé par le serveur (ou « Erreur serveur »).
 */

/**
 * Base du backend, lue depuis `VITE_API_URL` (jamais codée en dur).
 * Vide = même origine (développement derrière le proxy Vite).
 */
export const API_BASE: string = (
  import.meta.env.VITE_API_URL as string | undefined ?? ""
).replace(/\/+$/, "");

/** Préfixe un chemin (`/api/...`, `/auth/api/...`, `/static/...`) par la base backend. */
export function apiUrl(path: string): string {
  return `${API_BASE}${path.startsWith("/") ? path : `/${path}`}`;
}

export interface ApiRequestOptions {
  method?: string;
  body?: string;
  headers?: Record<string, string>;
  signal?: AbortSignal;
}

/** Lit le jeton CSRF injecté par Jinja dans `data-csrf-token` sur <body>. */
export function getCsrfToken(): string {
  return document.body?.dataset.csrfToken ?? "";
}

/** Message lisible d'une erreur interceptée (instance d'Error sinon repli). */
export function errorMessage(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
}

async function request<T>(url: string, options: ApiRequestOptions = {}): Promise<T> {
  const init: RequestInit = {
    method: options.method,
    body: options.body,
    headers: {
      "Content-Type": "application/json",
      "X-CSRFToken": getCsrfToken(),
      ...(options.headers ?? {}),
    },
    credentials: "include",
    signal: options.signal,
  };

  try {
    const response: Response = await fetch(apiUrl(url), init);
    const data: unknown = await response.json();
    if (!response.ok) {
      const message =
        typeof data === "object" && data !== null && "message" in data
          ? String((data as { message?: unknown }).message ?? "Erreur serveur")
          : "Erreur serveur";
      throw new Error(message);
    }
    return data as T;
  } catch (error) {
    console.error("API Error:", error);
    throw error;
  }
}

export const api = {
  request,
  get<T>(url: string, signal?: AbortSignal): Promise<T> {
    return request<T>(url, { signal });
  },
  post<T>(url: string, body?: unknown, signal?: AbortSignal): Promise<T> {
    return request<T>(url, {
      method: "POST",
      body: body === undefined ? undefined : JSON.stringify(body),
      signal,
    });
  },
  put<T>(url: string, body: unknown, signal?: AbortSignal): Promise<T> {
    return request<T>(url, { method: "PUT", body: JSON.stringify(body), signal });
  },
  del<T>(url: string, signal?: AbortSignal): Promise<T> {
    return request<T>(url, { method: "DELETE", signal });
  },
};
