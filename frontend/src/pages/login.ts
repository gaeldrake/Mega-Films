/**
 * Page SPA `login` : markup repris à l'identique de l'ancien
 * `frontend/login.html`, logique dans `../login-page.ts` (chargée paresseusement).
 */

import { mountPage } from "../login-page";
import type { PageContext } from "../router";

const HTML = `<div class="auth-page">
    <div class="auth-card">
        <a href="/" class="logo">
            <i class="fas fa-play-circle"></i>
            <span>Mega<span class="accent">Films</span></span>
        </a>

        <div class="auth-tabs">
            <button type="button" class="auth-tab active" data-tab="login">Connexion</button>
            <button type="button" class="auth-tab" data-tab="signup">Inscription</button>
        </div>

        <!-- Login Form -->
        <form id="loginForm" class="auth-form">
            <div class="form-group">
                <label for="loginEmail">Adresse email</label>
                <input type="email" id="loginEmail" class="form-input" placeholder="votre@email.com" required>
            </div>
            <div class="form-group">
                <label for="loginPassword">Mot de passe</label>
                <input type="password" id="loginPassword" class="form-input" placeholder="••••••••" required>
            </div>
            <div class="form-options">
                <label class="checkbox-label">
                    <input type="checkbox" id="rememberMe" checked> Se souvenir de moi
                </label>
                <a href="#" data-open-forgot>Mot de passe oublié ?</a>
            </div>
            <button type="submit" class="btn btn-primary" id="loginBtn" style="width:100%;justify-content:center;">
                <i class="fas fa-sign-in-alt"></i> Se connecter
            </button>
        </form>

        <!-- Signup Form -->
        <form id="signupForm" class="auth-form" style="display:none;">
            <div class="form-group">
                <label for="signupName">Nom d'utilisateur</label>
                <input type="text" id="signupName" class="form-input" placeholder="MonPseudo" required minlength="3">
            </div>
            <div class="form-group">
                <label for="signupEmail">Adresse email</label>
                <input type="email" id="signupEmail" class="form-input" placeholder="votre@email.com" required>
            </div>
            <div class="form-group">
                <label for="signupPassword">Mot de passe</label>
                <input type="password" id="signupPassword" class="form-input" placeholder="Min. 8 caractères, 1 majuscule, 1 chiffre" required minlength="8">
                <div id="passwordStrength" style="margin-top:8px;"></div>
            </div>
            <div class="form-group">
                <label class="checkbox-label">
                    <input type="checkbox" required id="acceptTerms">
                    J'accepte les <a href="#" style="color:var(--primary-light)">conditions d'utilisation</a>
                </label>
            </div>
            <button type="submit" class="btn btn-primary" id="signupBtn">
                <i class="fas fa-user-plus"></i> Créer mon compte
            </button>
        </form>

        <!-- Forgot Password Form -->
        <form id="forgotForm" class="auth-form" style="display:none;">
            <div style="text-align:center;margin-bottom:24px;">
                <i class="fas fa-envelope" style="font-size:var(--font-size-page);color:var(--primary);margin-bottom:12px;"></i>
                <h3>Mot de passe oublié</h3>
                <p style="color:var(--text-secondary);font-size:var(--font-size-md);">Entrez votre email pour recevoir un lien de réinitialisation.</p>
            </div>
            <div class="form-group">
                <label for="forgotEmail">Adresse email</label>
                <input type="email" id="forgotEmail" class="form-input" placeholder="votre@email.com" required>
            </div>
            <button type="submit" class="btn btn-primary">
                <i class="fas fa-paper-plane"></i> Envoyer le lien
            </button>
            <div style="text-align:center;margin-top:16px;">
                <a href="#" style="color:var(--primary-light);font-size:var(--font-size-md);">
                    <i class="fas fa-arrow-left"></i> Retour à la connexion
                </a>
            </div>
        </form>

        <div class="auth-divider" id="authDivider">ou continuer avec</div>

        <div class="social-auth" id="socialAuth">
            <button type="button" data-provider="google"><i class="fab fa-google"></i></button>
            <button type="button" data-provider="facebook"><i class="fab fa-facebook-f"></i></button>
            <button type="button" data-provider="apple"><i class="fab fa-apple"></i></button>
            <button type="button" data-provider="twitter"><i class="fab fa-twitter"></i></button>
        </div>

        <div class="auth-footer" id="authFooter">
            En vous inscrivant, vous bénéficiez d'un accès gratuit immédiat.<br>
            <a href="/pricing">Voir les plans Premium →</a>
        </div>
    </div>
</div>`;

export async function mount(ctx: PageContext): Promise<(() => void) | void> {
  document.title = 'Connexion - Mega Films';
  ctx.root.innerHTML = HTML;
  return mountPage(ctx);
}
