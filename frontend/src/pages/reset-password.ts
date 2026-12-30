/**
 * Page SPA `reset-password` : markup repris à l'identique de l'ancien
 * `frontend/reset-password.html`, logique dans `../reset-password-page.ts` (chargée paresseusement).
 */

import { mountPage } from "../reset-password-page";
import type { PageContext } from "../router";

const HTML = `<div class="auth-page">
    <div class="auth-card">
        <a href="/" class="logo">
            <i class="fas fa-play-circle"></i>
            <span>Mega<span class="accent">Films</span></span>
        </a>

        <form id="resetPasswordForm" class="auth-form">
            <div style="text-align:center;margin-bottom:24px;">
                <i class="fas fa-key" style="font-size:var(--font-size-page);color:var(--primary);margin-bottom:12px;"></i>
                <h3>Réinitialiser le mot de passe</h3>
                <p style="color:var(--text-secondary);font-size:var(--font-size-md);">Choisissez un nouveau mot de passe pour votre compte.</p>
            </div>
            <div class="form-group">
                <label for="resetPassword">Nouveau mot de passe</label>
                <input type="password" id="resetPassword" class="form-input" placeholder="Min. 8 caractères, 1 majuscule, 1 chiffre" required minlength="8">
            </div>
            <div class="form-group">
                <label for="resetPasswordConfirm">Confirmer le mot de passe</label>
                <input type="password" id="resetPasswordConfirm" class="form-input" placeholder="••••••••" required minlength="8">
            </div>
            <p id="resetPasswordMessage" style="color:var(--text-muted);font-size:var(--font-size-md);text-align:center;"></p>
            <button type="submit" class="btn btn-primary" id="resetPasswordBtn">
                <i class="fas fa-key"></i> Réinitialiser le mot de passe
            </button>
        </form>

        <div class="auth-footer">
            <a href="/auth/login">Retour à la connexion</a>
        </div>
    </div>
</div>`;

export async function mount(ctx: PageContext): Promise<(() => void) | void> {
  document.title = 'Réinitialiser le mot de passe - Mega Films';
  ctx.root.innerHTML = HTML;
  return mountPage(ctx);
}
