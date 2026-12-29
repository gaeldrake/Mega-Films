/**
 * Page SPA `verify-email` : markup repris à l'identique de l'ancien
 * `frontend/verify-email.html`, logique dans `../verify-email-page.ts` (chargée paresseusement).
 */

import { mountPage } from "../verify-email-page";
import type { PageContext } from "../router";

const HTML = `<div class="auth-page">
    <div class="auth-card">
        <a href="/" class="logo">
            <i class="fas fa-play-circle"></i>
            <span>Stream<span class="accent">Vault</span></span>
        </a>

        <div class="auth-form" style="text-align:center;">
            <i class="fas fa-envelope-open" style="font-size:2rem;color:var(--primary);margin-bottom:12px;"></i>
            <h3>Vérification de l'email</h3>
            <p style="color:var(--text-secondary);font-size:0.9rem;" id="verifyEmailMessage">Vérification en cours...</p>
            <a href="/auth/login" class="btn btn-primary" id="verifyEmailLoginLink" style="display:none;">
                <i class="fas fa-sign-in-alt"></i> Se connecter
            </a>
        </div>
    </div>
</div>`;

export async function mount(ctx: PageContext): Promise<(() => void) | void> {
  document.title = "Vérification de l'email - StreamVault";
  ctx.root.innerHTML = HTML;
  return mountPage(ctx);
}
