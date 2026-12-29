/**
 * Page `/auth/login` (SPA) : si l'utilisateur est déjà connecté, on
 * navigue vers l'accueil (comportement historique de la route Flask) ;
 * sinon les onglets/formulaires sont initialisés par login.ts.
 * Le shell (CSRF + utilisateur) est déjà chargé une fois par la SPA.
 */

import { initLoginPage } from "./login";
import { spaNavigate } from "./nav";
import type { PageContext } from "./router";

export async function mountPage(ctx: PageContext): Promise<void> {
  if (ctx.user) {
    spaNavigate("/");
    return;
  }
  initLoginPage(ctx.signal);
}
