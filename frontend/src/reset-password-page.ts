/**
 * Page de réinitialisation atteinte par le lien de l'e-mail Flask
 * (`/auth/reset-password/<token>`) : le jeton est lu dans le chemin
 * et envoyé à `POST /auth/api/reset-password`.
 */

import { api, errorMessage } from "./api";
import { byId } from "./dom";
import { spaNavigate } from "./nav";
import type { PageContext } from "./router";
import type { PasswordResetResponse } from "./types/api";
import { showToast } from "./ui";

function tokenFromPath(path: string): string {
  const parts: string[] = path.split("/").filter(Boolean);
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

export async function mountPage(ctx: PageContext): Promise<(() => void) | void> {
  const token: string = tokenFromPath(ctx.path);
  let redirectTimer: ReturnType<typeof setTimeout> | undefined;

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
          { token, password },
          ctx.signal,
        );
        if (ctx.signal.aborted) return;
        setMessage(data.message);
        showToast(data.message, "success");
        redirectTimer = window.setTimeout(() => {
          spaNavigate("/auth/login");
        }, 1500);
      } catch (error) {
        if (!ctx.signal.aborted) {
          setMessage(errorMessage(error, "Impossible de réinitialiser le mot de passe."));
        }
      }
    })();
  });

  return () => {
    if (redirectTimer !== undefined) clearTimeout(redirectTimer);
  };
}
