/**
 * Page /auth/login : onglets connexion/inscription/mot de passe oublié,
 * soumissions des formulaires et jauge de force du mot de passe
 * (script inline historique de login.html).
 */

import { api, errorMessage } from "./api";
import { byId } from "./dom";
import { spaNavigate } from "./nav";
import { connectNotificationSSE, initNotifications } from "./notifications";
import { refreshSession } from "./shell";
import { showToast } from "./ui";
import type { LoginResponse, PasswordResetResponse, RegisterResponse } from "./types/api";

type AuthTabName = "login" | "signup" | "forgot";

const FORM_BY_TAB: Record<AuthTabName, string> = {
  login: "loginForm",
  signup: "signupForm",
  forgot: "forgotForm",
};

function switchTab(tab: string): void {
  document.querySelectorAll(".auth-tab").forEach((t: Element) => t.classList.remove("active"));
  document.querySelector(`.auth-tab[data-tab="${tab}"]`)?.classList.add("active");

  document.querySelectorAll<HTMLElement>(".auth-form").forEach((f: HTMLElement) => {
    f.style.display = "none";
  });

  const formId: string | undefined = FORM_BY_TAB[tab as AuthTabName];
  const form: HTMLElement | null = formId ? byId(formId) : null;
  if (form) form.style.display = "block";

  const extras: string[] = ["authDivider", "socialAuth", "authFooter"];
  extras.forEach((id: string) => {
    const el: HTMLElement | null = byId(id);
    if (el) el.style.display = tab === "forgot" ? "none" : "";
  });
}

function socialLogin(provider: string): void {
  showToast(`Connexion ${provider}... (bientôt disponible)`, "info");
}

function inputValue(id: string): string {
  return byId<HTMLInputElement>(id)?.value ?? "";
}

export function initLoginPage(signal?: AbortSignal): void {
  if (!byId("loginForm")) return;

  document.querySelectorAll<HTMLElement>(".auth-tab").forEach((btn: HTMLElement) => {
    btn.addEventListener("click", () => switchTab(btn.dataset.tab ?? ""));
  });

  document.querySelectorAll<HTMLElement>("[data-open-forgot]").forEach((link: HTMLElement) => {
    link.addEventListener("click", () => switchTab("forgot"));
  });

  document.querySelectorAll<HTMLElement>("[data-provider]").forEach((btn: HTMLElement) => {
    btn.addEventListener("click", () => socialLogin(btn.dataset.provider ?? ""));
  });

  // Login
  byId<HTMLFormElement>("loginForm")?.addEventListener("submit", async (e: SubmitEvent) => {
    e.preventDefault();
    const btn: HTMLButtonElement | null = byId<HTMLButtonElement>("loginBtn");
    if (btn) {
      btn.disabled = true;
      btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Connexion...';
    }

    try {
      const data: LoginResponse = await api.post<LoginResponse>(
        "/auth/api/login",
        {
          email: inputValue("loginEmail"),
          password: inputValue("loginPassword"),
          remember: byId<HTMLInputElement>("rememberMe")?.checked ?? false,
        },
        signal,
      );
      showToast("✅ " + data.message, "success");
      await refreshSession();
      initNotifications();
      connectNotificationSSE();
      setTimeout(() => {
        if (!signal?.aborted) spaNavigate("/");
      }, 1000);
    } catch (error) {
      showToast(errorMessage(error, "Erreur serveur"), "error");
      if (btn) {
        btn.disabled = false;
        btn.innerHTML = '<i class="fas fa-sign-in-alt"></i> Se connecter';
      }
    }
  });

  // Signup
  byId<HTMLFormElement>("signupForm")?.addEventListener("submit", async (e: SubmitEvent) => {
    e.preventDefault();
    const btn: HTMLButtonElement | null = byId<HTMLButtonElement>("signupBtn");
    if (btn) {
      btn.disabled = true;
      btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Inscription...';
    }

    try {
      const data: RegisterResponse = await api.post<RegisterResponse>(
        "/auth/api/register",
        {
          username: inputValue("signupName"),
          email: inputValue("signupEmail"),
          password: inputValue("signupPassword"),
        },
        signal,
      );
      showToast("✅ " + data.message, "success");
      await refreshSession();
      initNotifications();
      connectNotificationSSE();
      setTimeout(() => {
        if (!signal?.aborted) spaNavigate("/");
      }, 1500);
    } catch (error) {
      showToast(errorMessage(error, "Erreur serveur"), "error");
      if (btn) {
        btn.disabled = false;
        btn.innerHTML = '<i class="fas fa-user-plus"></i> Créer mon compte';
      }
    }
  });

  // Forgot Password
  byId<HTMLFormElement>("forgotForm")?.addEventListener("submit", async (e: SubmitEvent) => {
    e.preventDefault();
    try {
      const data: PasswordResetResponse = await api.post<PasswordResetResponse>(
        "/auth/api/forgot-password",
        { email: inputValue("forgotEmail") },
        signal,
      );
      showToast("📧 " + data.message, "success");
    } catch (error) {
      showToast(errorMessage(error, "Erreur serveur"), "error");
    }
  });

  // Password strength
  byId<HTMLInputElement>("signupPassword")?.addEventListener("input", (e: Event) => {
    const password: string = (e.target as HTMLInputElement).value;
    const el: HTMLElement | null = byId("passwordStrength");
    if (!el) return;
    let strength: number = 0;
    if (password.length >= 8) strength++;
    if (/[A-Z]/.test(password)) strength++;
    if (/[a-z]/.test(password)) strength++;
    if (/[0-9]/.test(password)) strength++;
    if (/[^A-Za-z0-9]/.test(password)) strength++;

    const colors: string[] = [
      "var(--danger)",
      "var(--danger)",
      "var(--warning)",
      "var(--success)",
      "var(--accent)",
    ];
    const labels: string[] = ["Très faible", "Faible", "Moyen", "Fort", "Excellent"];
    const pct: number = (strength / 5) * 100;

    if (password.length > 0) {
      el.innerHTML = `
            <div style="height:4px;background:var(--border);border-radius:var(--radius-2);overflow:hidden;">
                <div style="height:100%;width:${pct}%;background:${colors[strength - 1] || colors[0]};transition:all 0.3s;border-radius:var(--radius-2);"></div>
            </div>
            <span style="font-size:var(--font-size-2xs);color:${colors[strength - 1] || colors[0]};margin-top:4px;display:block;">${labels[strength - 1] || labels[0]}</span>
        `;
    } else {
      el.innerHTML = "";
    }
  });
}
