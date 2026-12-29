/**
 * Page atteinte par le lien de vérification de l'e-mail de bienvenue
 * (`/auth/verify/<token>`) : le jeton est envoyé à
 * `POST /auth/api/verify`, puis navigation vers la connexion,
 * comme la route Flask historique (flash + redirect).
 */

import { api, errorMessage } from "./api";
import { byId } from "./dom";
import { spaNavigate } from "./nav";
import type { PageContext } from "./router";
import type { PasswordResetResponse } from "./types/api";

function tokenFromPath(path: string): string {
  const parts: string[] = path.split("/").filter(Boolean);
  const raw: string = parts[parts.length - 1] ?? "";
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

export async function mountPage(ctx: PageContext): Promise<(() => void) | void> {
  const messageEl: HTMLElement | null = byId("verifyEmailMessage");
  let redirectTimer: ReturnType<typeof setTimeout> | undefined;
  try {
    const data: PasswordResetResponse = await api.post<PasswordResetResponse>(
      "/auth/api/verify",
      { token: tokenFromPath(ctx.path) },
      ctx.signal,
    );
    if (ctx.signal.aborted) return;
    if (messageEl) messageEl.textContent = data.message;
    const link: HTMLElement | null = byId("verifyEmailLoginLink");
    if (link) link.style.display = "";
    redirectTimer = window.setTimeout(() => {
      spaNavigate("/auth/login");
    }, 2000);
  } catch (error) {
    if (ctx.signal.aborted) return;
    if (messageEl) {
      messageEl.textContent = errorMessage(error, "Token de vérification invalide.");
    }
    const link: HTMLElement | null = byId("verifyEmailLoginLink");
    if (link) link.style.display = "";
  }

  return () => {
    if (redirectTimer !== undefined) clearTimeout(redirectTimer);
  };
}
