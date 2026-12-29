/**
 * Page de réinitialisation atteinte par le lien de l'e-mail Flask
 * (`/auth/reset-password/<token>`) : le jeton est lu dans l'URL et
 * envoyé à `POST /auth/api/reset-password` (route existante).
 */

import { api, errorMessage } from "./api";
import { byId } from "./dom";
import { loadPublicShell } from "./shell";
import type { PasswordResetResponse } from "./types/api";
import { showToast } from "./ui";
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

function setMessage(text: string): void {
  const el: HTMLElement | null = byId("resetPasswordMessage");
  if (el) el.textContent = text;
}

await loadPublicShell();
await import("./app");

const form: HTMLFormElement | null = byId<HTMLFormElement>("resetPasswordForm");
form?.addEventListener("submit", (event: SubmitEvent) => {
  event.preventDefault();
  void (async (): Promise<void> => {
    const passwordEl: HTMLInputElement | null = byId<HTMLInputElement>("resetPassword");
    const confirmEl: HTMLInputElement | null = byId<HTMLInputElement>("resetPasswordConfirm");
    const password: string = passwordEl?.value ?? "";
    const confirm: string = confirmEl?.value ?? "";
    if (password !== confirm) {
      setMessage("Les mots de passe ne correspondent pas.");
      return;
    }
    try {
      const data: PasswordResetResponse = await api.post<PasswordResetResponse>(
        "/auth/api/reset-password",
        { token: tokenFromUrl(), password },
      );
      setMessage(data.message);
      showToast(data.message, "success");
      window.setTimeout(() => {
        window.location.href = "/auth/login";
      }, 1500);
    } catch (error) {
      setMessage(errorMessage(error, "Impossible de réinitialiser le mot de passe."));
    }
  })();
});
