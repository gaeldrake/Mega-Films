/**
 * Page SPA `profile` : markup repris à l'identique de l'ancien
 * `frontend/profile.html`, logique dans `../profile-page.ts` (chargée paresseusement).
 */

import { mountPage } from "../profile-page";
import type { PageContext } from "../router";

const HTML = `<section class="catalog-page">
    <div class="container" style="max-width:900px;">
        <!-- Loading -->
        <div style="text-align:center;padding:var(--space-80) var(--space-20);" id="profileLoading">
            <i class="fas fa-spinner fa-spin" style="font-size:var(--font-size-4xl);color:var(--text-muted);margin-bottom:16px;"></i>
            <h3 style="color:var(--text-secondary);">Chargement...</h3>
            <p style="color:var(--text-muted);">Récupération de votre profil.</p>
        </div>

        <!-- Error -->
        <div style="text-align:center;padding:var(--space-80) var(--space-20);display:none;" id="profileError">
            <i class="fas fa-exclamation-circle" style="font-size:var(--font-size-4xl);color:var(--text-muted);margin-bottom:16px;"></i>
            <h3 style="color:var(--text-secondary);">Erreur de chargement</h3>
            <p style="color:var(--text-muted);" id="profileErrorMessage">Impossible de charger votre profil.</p>
            <button type="button" class="btn btn-outline" style="margin-top:16px;" id="profileRetryBtn">Réessayer</button>
        </div>

        <div id="profileContent" style="display:none;">
        <!-- Profile Header -->
        <div style="background:var(--bg-card);border:var(--border-width) solid var(--border);border-radius:var(--radius-lg);padding:var(--space-40);margin-bottom:32px;">
            <div style="display:flex;align-items:center;gap:var(--space-24);flex-wrap:wrap;">
                <div style="position:relative;">
                    <div style="width:100px;height:100px;border-radius:50%;overflow:hidden;border:var(--border-width-lg) solid var(--primary);">
                        <img src="" style="width:100%;height:100%;object-fit:cover;" id="profileAvatarImg">
                    </div>
                    <label for="avatarUpload" style="position:absolute;bottom:0;right:0;width:32px;height:32px;border-radius:50%;background:var(--primary);display:flex;align-items:center;justify-content:center;cursor:pointer;border:var(--border-width-md) solid var(--bg-card);">
                        <i class="fas fa-camera" style="font-size:var(--font-size-2xs);color:white;"></i>
                    </label>
                    <input type="file" id="avatarUpload" accept="image/*" style="display:none;">
                </div>
                <div style="flex:1;">
                    <h2 id="profileUsername"></h2>
                    <p style="color:var(--text-muted);" id="profileEmail"></p>
                    <div style="display:flex;gap:var(--space-12);margin-top:12px;flex-wrap:wrap;">
                        <span class="badge badge-free" style="font-size:var(--font-size-xs);padding:var(--space-6) var(--space-16);" id="profilePlanBadge">Plan Gratuit</span>
                        <span style="color:var(--text-muted);font-size:var(--font-size-sm);">
                            <i class="fas fa-calendar"></i> <span id="profileMemberSince"></span>
                        </span>
                    </div>
                </div>
                <a href="/pricing" class="btn btn-primary btn-sm" id="profileUpgradeLink"><i class="fas fa-crown"></i> Passer Premium</a>
            </div>
        </div>

        <!-- Tabs -->
        <div class="tabs" style="margin-bottom:32px;">
            <button class="tab active" data-profile-tab="watchlist"><i class="fas fa-bookmark"></i> <span id="tabCountWatchlist">Ma Liste (0)</span></button>
            <button class="tab" data-profile-tab="history"><i class="fas fa-history"></i> <span id="tabCountHistory">Historique (0)</span></button>
            <button class="tab" data-profile-tab="payments"><i class="fas fa-credit-card"></i> <span id="tabCountPayments">Paiements (0)</span></button>
            <button class="tab" data-profile-tab="settings"><i class="fas fa-cog"></i> Paramètres</button>
        </div>

        <!-- Watchlist -->
        <div id="tab-watchlist" class="profile-tab">
            <h3 style="margin-bottom:20px;"><i class="fas fa-bookmark" style="color:var(--primary);margin-right:8px;"></i> Ma Liste</h3>
            <div id="watchlistContent"></div>
        </div>

        <!-- History -->
        <div id="tab-history" class="profile-tab" style="display:none;">
            <h3 style="margin-bottom:20px;"><i class="fas fa-history" style="color:var(--accent);margin-right:8px;"></i> Historique</h3>
            <div id="historyContent"></div>
        </div>

        <!-- Payments -->
        <div id="tab-payments" class="profile-tab" style="display:none;">
            <h3 style="margin-bottom:20px;"><i class="fas fa-credit-card" style="color:var(--warning);margin-right:8px;"></i> Paiements</h3>
            <div id="paymentsContent"></div>
        </div>

        <!-- Settings -->
        <div id="tab-settings" class="profile-tab" style="display:none;">
            <h3 style="margin-bottom:20px;"><i class="fas fa-cog" style="color:var(--text-secondary);margin-right:8px;"></i> Paramètres</h3>

            <div style="background:var(--bg-card);border:var(--border-width) solid var(--border);border-radius:var(--radius-lg);padding:var(--space-32);margin-bottom:24px;">
                <h4 style="margin-bottom:20px;">Informations personnelles</h4>
                <form id="profileForm">
                    <div class="form-group">
                        <label>Nom d'utilisateur</label>
                        <input type="text" class="form-input" id="editUsername" value="">
                    </div>
                    <div class="form-group">
                        <label>Email</label>
                        <input type="email" class="form-input" id="editEmail" value="">
                    </div>
                    <div class="form-group">
                        <label>Bio</label>
                        <textarea class="form-input" id="editBio" rows="3" style="resize:vertical;"></textarea>
                    </div>
                    <button type="submit" class="btn btn-primary btn-sm"><i class="fas fa-save"></i> Sauvegarder</button>
                </form>
            </div>

            <div style="background:var(--bg-card);border:var(--border-width) solid var(--border);border-radius:var(--radius-lg);padding:var(--space-32);margin-bottom:24px;">
                <h4 style="margin-bottom:20px;">Changer le mot de passe</h4>
                <form id="passwordForm">
                    <div class="form-group">
                        <label>Mot de passe actuel</label>
                        <input type="password" class="form-input" id="currentPassword" required>
                    </div>
                    <div class="form-group">
                        <label>Nouveau mot de passe</label>
                        <input type="password" class="form-input" id="newPassword" required minlength="8">
                    </div>
                    <button type="submit" class="btn btn-primary btn-sm"><i class="fas fa-lock"></i> Changer</button>
                </form>
            </div>

            <div style="background:var(--bg-card);border:var(--border-width) solid rgba(255,107,107,0.3);border-radius:var(--radius-lg);padding:var(--space-32);">
                <h4 style="color:var(--danger);margin-bottom:12px;"><i class="fas fa-exclamation-triangle"></i> Zone de danger</h4>
                <p style="color:var(--text-muted);font-size:var(--font-size-md);margin-bottom:16px;">La suppression de votre compte est irréversible.</p>
                <button class="btn btn-danger btn-sm" id="deleteAccountBtn">
                    <i class="fas fa-trash"></i> Supprimer mon compte
                </button>
            </div>
        </div>
        </div>
    </div>
</section>`;

export async function mount(ctx: PageContext): Promise<(() => void) | void> {
  document.title = 'Mon Profil - Mega Films';
  ctx.root.innerHTML = HTML;
  return mountPage(ctx);
}
