/**
 * Page `/pricing` migrée : plans, tableau comparatif et FAQ sont statiques
 * (contenu codé en dur dans le template Jinja d'origine) ; seuls le
 * bandeau de plan actuel et l'état des boutons dépendent de l'utilisateur,
 * résolu par `GET /auth/api/me` via le shell.
 */

import { byId, escapeHtml } from "./dom";
import { loadPublicShell, setTextById, setVisibleById } from "./shell";
import type { UserPrivate } from "./types/api";
import "./navbar";

/** Formate une date ISO en JJ/MM/AAAA (format `%d/%m/%Y` de Jinja). */
function formatDateFr(iso: string): string {
  const match: RegExpMatchArray | null = iso.match(/^(\d{4})-(\d{2})-(\d{2})/);
  return match ? `${match[3]}/${match[2]}/${match[1]}` : escapeHtml(iso);
}

function applyPricingState(user: UserPrivate | null): void {
  if (!user) return; // état visiteur déjà en place dans le HTML statique

  const banner: HTMLElement | null = byId("currentPlanBanner");
  if (banner) banner.style.display = "flex";

  const planName: HTMLElement | null = byId("currentPlanName");
  if (planName) {
    planName.textContent = (user.plan ?? "free").charAt(0).toUpperCase() + (user.plan ?? "free").slice(1);
    planName.style.color = user.is_premium ? "var(--primary-light)" : "var(--success)";
  }

  if (user.subscription_ends_at) {
    setTextById("subscriptionExpiry", `Expire le ${formatDateFr(user.subscription_ends_at)}`);
    setVisibleById("subscriptionExpiry", true);
  }
  setVisibleById("cancelSubscriptionBtn", user.is_premium);

  const plan: string = user.plan ?? "free";
  setVisibleById("planFreeAnon", false);
  setVisibleById("planFreeCurrent", plan === "free");
  setVisibleById("planPremiumCurrent", plan === "premium");
  setVisibleById("planPremiumBtn", plan !== "premium");
  setVisibleById("planFamilyCurrent", plan === "family");
  setVisibleById("planFamilyBtn", plan !== "family");
}

const currentUser: UserPrivate | null = await loadPublicShell();
await import("./app");
applyPricingState(currentUser);
