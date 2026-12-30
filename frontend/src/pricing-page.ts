/**
 * Page `/pricing` migrée : plans, tableau comparatif et FAQ sont statiques
 * (contenu codé en dur dans le template Jinja d'origine) ; seuls le
 * bandeau de plan actuel et l'état des boutons dépendent de l'utilisateur,
 * résolu par `GET /auth/api/me` via le shell.
 */

import { byId, escapeHtml } from "./dom";
import { initPricingPage } from "./account";
import type { PageContext } from "./router";
import { setTextById, setVisibleById } from "./shell";
import type { UserPrivate } from "./types/api";

/** Formate une date ISO en JJ/MM/AAAA (format `%d/%m/%Y` de Jinja). */
function formatDateFr(iso: string): string {
  const match: RegExpMatchArray | null = iso.match(/^(\d{4})-(\d{2})-(\d{2})/);
  return match ? `${match[3]}/${match[2]}/${match[1]}` : escapeHtml(iso);
}

function applyPricingState(user: UserPrivate | null): void {
  if (!user) {
    // Visiteur (Jinja d'origine) : lien gratuit + boutons Premium/Family
    // visibles, badges "Plan actuel" masqués. Le template statique les
    // déclare tous en display:none — c'est ici qu'on les révèle.
    setVisibleById("planFreeAnon", true);
    setVisibleById("planFreeCurrent", false);
    setVisibleById("planPremiumCurrent", false);
    setVisibleById("planPremiumBtn", true);
    setVisibleById("planFamilyCurrent", false);
    setVisibleById("planFamilyBtn", true);
    return;
  }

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

export async function mountPage(ctx: PageContext): Promise<void> {
  initPricingPage();
  applyPricingState(ctx.user);
}
