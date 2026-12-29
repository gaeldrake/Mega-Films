/**
 * Compte et abonnements : souscription (Stripe ou démo), annulation,
 * déconnexion, et interactions de la page /pricing (FAQ, boutons d'offres).
 */

import { api, errorMessage } from "./api";
import { byId, escapeHtml, getAppConfig } from "./dom";
import { showToast } from "./ui";
import type {
  LogoutResponse,
  SubscriptionCancelResponse,
  SubscriptionCheckoutResponse,
} from "./types/api";

export async function subscribe(plan: string, btn: HTMLButtonElement | null): Promise<void> {
  if (!getAppConfig().isAuthenticated) {
    window.location.href = "/auth/login";
    return;
  }

  if (btn) {
    btn.disabled = true;
    btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Traitement...';
  }

  try {
    const data: SubscriptionCheckoutResponse = await api.post<SubscriptionCheckoutResponse>(
      "/api/subscriptions/create-checkout",
      { plan },
    );
    if ("checkout_url" in data) {
      window.location.href = data.checkout_url;
    } else {
      showToast(data.message, "success");
      setTimeout(() => location.reload(), 1500);
    }
  } catch (error) {
    showToast(errorMessage(error, "Erreur serveur"), "error");
    if (btn) {
      btn.disabled = false;
      btn.innerHTML = `<i class="fas fa-crown"></i> Choisir ${escapeHtml(plan)}`;
    }
  }
}

async function cancelSubscription(): Promise<void> {
  if (!confirm("Êtes-vous sûr de vouloir annuler votre abonnement ?")) return;
  try {
    const data: SubscriptionCancelResponse = await api.post<SubscriptionCancelResponse>(
      "/api/subscriptions/cancel",
    );
    showToast(data.message, "success");
    setTimeout(() => location.reload(), 2000);
  } catch (error) {
    showToast(errorMessage(error, "Erreur serveur"), "error");
  }
}

export function initLogout(): void {
  const logoutBtn: HTMLButtonElement | null = byId<HTMLButtonElement>("logoutBtn");
  if (!logoutBtn) return;
  logoutBtn.addEventListener("click", async () => {
    try {
      await api.post<LogoutResponse>("/auth/api/logout");
      showToast("👋 À bientôt !", "success");
      setTimeout(() => {
        window.location.href = "/";
      }, 1000);
    } catch {
      window.location.href = "/";
    }
  });
}

/** Interactions propres à la page /pricing (script inline historique). */
export function initPricingPage(): void {
  // FAQ Toggle
  document.querySelectorAll<HTMLElement>(".faq-toggle").forEach((btn: HTMLElement) => {
    btn.addEventListener("click", () => {
      const item: HTMLElement | null = btn.parentElement;
      if (!item) return;
      const content: HTMLElement | null = item.querySelector(".faq-content");
      const icon: HTMLElement | null = btn.querySelector(".fa-chevron-down");
      if (!content || !icon) return;
      const isOpen: boolean = content.style.maxHeight !== "" && content.style.maxHeight !== "0px";

      // Close all
      document
        .querySelectorAll<HTMLElement>(".faq-content")
        .forEach((c: HTMLElement) => {
          c.style.maxHeight = "0";
        });
      document.querySelectorAll<HTMLElement>(".faq-toggle .fa-chevron-down").forEach((i: HTMLElement) => {
        i.style.transform = "rotate(0deg)";
      });

      if (!isOpen) {
        content.style.maxHeight = `${content.scrollHeight}px`;
        icon.style.transform = "rotate(180deg)";
      }
    });
  });

  byId("cancelSubscriptionBtn")?.addEventListener("click", () => {
    void cancelSubscription();
  });

  document.querySelectorAll<HTMLButtonElement>("[data-plan]").forEach((btn: HTMLButtonElement) => {
    btn.addEventListener("click", () => {
      void subscribe(btn.dataset.plan ?? "", btn);
    });
  });
}
