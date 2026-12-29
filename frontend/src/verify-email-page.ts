/**
 * Page atteinte par le lien de vérification de l'e-mail de bienvenue
 * (`/auth/verify/<token>`) : le jeton est envoyé à
 * `POST /auth/api/verify`, puis redirection vers la connexion,
 * comme la route Flask historique (flash + redirect).
 */

import { api, errorMessage } from "./api";
import { byId } from "./dom";
import { loadPublicShell } from "./shell";
import type { PasswordResetResponse } from "./types/api";
import "./navbar";

function tokenFromUrl(): string {
  const parts: string[] = window.location.pathname.split("/").filter(Boolean);
  const raw: string = parts[parts.length - 1] ?? "";
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

await loadPublicShell();
await import("./app");

const messageEl: HTMLElement | null = byId("verifyEmailMessage");
try {
  const data: PasswordResetResponse = await api.post<PasswordResetResponse>("/auth/api/verify", {
    token: tokenFromUrl(),
  });
  if (messageEl) messageEl.textContent = data.message;
  const link: HTMLElement | null = byId("verifyEmailLoginLink");
  if (link) link.style.display = "";
  window.setTimeout(() => {
    window.location.href = "/auth/login";
  }, 2000);
} catch (error) {
  if (messageEl) {
    messageEl.textContent = errorMessage(error, "Token de vérification invalide.");
  }
  const link: HTMLElement | null = byId("verifyEmailLoginLink");
  if (link) link.style.display = "";
}
