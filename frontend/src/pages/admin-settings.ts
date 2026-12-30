/**
 * Page admin SPA `admin-settings` : contenu repris à l'identique de
 * l'ancien `frontend/admin/settings.html`, enveloppé dans les partials admin d'origine
 * (sidebar + topbar), logique dans `../admin-settings-page.ts`.
 */

import { mountPage } from "../admin-settings-page";
import adminClose from "../../partials/admin-close.html?raw";
import adminOpen from "../../partials/admin-open.html?raw";
import type { PageContext } from "../router";

const HTML = `${adminOpen}<div id="adminLoading" style="text-align:center;padding:var(--space-60);color:var(--text-muted);">
    <i class="fas fa-spinner fa-spin" style="font-size:var(--font-size-page);"></i>
    <p style="margin-top:12px;">Chargement...</p>
</div>

<div id="adminError" style="display:none;text-align:center;padding:var(--space-60);color:var(--text-muted);">
    <i class="fas fa-exclamation-circle" style="font-size:var(--font-size-page);"></i>
    <p style="margin-top:12px;" id="adminErrorMessage">Impossible de charger les données.</p>
    <button type="button" class="btn btn-outline btn-sm" style="margin-top:12px;" id="adminRetryBtn">Réessayer</button>
</div>

<div id="adminContent" style="display:none;">
<div class="page-header">
  <div class="page-title">
    <h1>Paramètres</h1>
    <p>Configuration générale de la plateforme Mega Films</p>
  </div>
  <button class="btn btn-primary" data-toast="Enregistrement en cours..." data-toast-type="info">
    <i class="fas fa-save"></i> Enregistrer tout
  </button>
</div>

<div class="tabs" style="margin-bottom:24px;">
  <button class="tab active" data-settings-tab="general"><i class="fas fa-cog"></i> Général</button>
  <button class="tab" data-settings-tab="plans"><i class="fas fa-crown"></i> Plans & Prix</button>
  <button class="tab" data-settings-tab="email"><i class="fas fa-envelope"></i> Email</button>
  <button class="tab" data-settings-tab="security"><i class="fas fa-shield-alt"></i> Sécurité</button>
  <button class="tab" data-settings-tab="database"><i class="fas fa-database"></i> Base de données</button>
</div>

<!-- GÉNÉRAL -->
<div id="settings-general">
  <div class="form-panel">
    <div class="form-panel-header"><i class="fas fa-info-circle"></i><h3>Informations de la plateforme</h3></div>
    <div class="form-panel-body">
      <div class="form-grid">
        <div>
          <label class="form-label">Nom de la plateforme</label>
          <input type="text" class="admin-input" value="Mega Films">
        </div>
        <div>
          <label class="form-label">URL du site</label>
          <input type="text" class="admin-input" value="http://localhost:5000">
        </div>
        <div>
          <label class="form-label">Email de contact</label>
          <input type="email" class="admin-input" id="settingsContactEmail" placeholder="Adresse e-mail de contact">
        </div>
        <div>
          <label class="form-label">Langue par défaut</label>
          <select class="admin-select">
            <option selected>Français</option>
            <option>English</option>
          </select>
        </div>
        <div style="grid-column:1/-1;">
          <label class="form-label">Description</label>
          <textarea class="admin-textarea" style="min-height:70px;">Films, Séries & Musique en streaming.</textarea>
        </div>
      </div>
    </div>
  </div>

  <div class="form-panel">
    <div class="form-panel-header"><i class="fas fa-toggle-on"></i><h3>Fonctionnalités</h3></div>
    <div class="form-panel-body">
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:var(--space-12);">
        <label style="display:flex;align-items:center;justify-content:space-between;background:var(--bg-elevated);border:var(--border-width) solid var(--border);border-radius:var(--radius);padding:var(--space-12) var(--space-14);cursor:pointer;">
          <span style="font-size:var(--font-size-sm);font-weight:500;">Inscriptions ouvertes</span>
          <input type="checkbox" checked style="width:16px;height:16px;accent-color:var(--primary);cursor:pointer;">
        </label>
        <label style="display:flex;align-items:center;justify-content:space-between;background:var(--bg-elevated);border:var(--border-width) solid var(--border);border-radius:var(--radius);padding:var(--space-12) var(--space-14);cursor:pointer;">
          <span style="font-size:var(--font-size-sm);font-weight:500;">Mode maintenance</span>
          <input type="checkbox" style="width:16px;height:16px;accent-color:var(--primary);cursor:pointer;">
        </label>
        <label style="display:flex;align-items:center;justify-content:space-between;background:var(--bg-elevated);border:var(--border-width) solid var(--border);border-radius:var(--radius);padding:var(--space-12) var(--space-14);cursor:pointer;">
          <span style="font-size:var(--font-size-sm);font-weight:500;">Chat live</span>
          <input type="checkbox" checked style="width:16px;height:16px;accent-color:var(--primary);cursor:pointer;">
        </label>
        <label style="display:flex;align-items:center;justify-content:space-between;background:var(--bg-elevated);border:var(--border-width) solid var(--border);border-radius:var(--radius);padding:var(--space-12) var(--space-14);cursor:pointer;">
          <span style="font-size:var(--font-size-sm);font-weight:500;">Notifications SSE</span>
          <input type="checkbox" checked style="width:16px;height:16px;accent-color:var(--primary);cursor:pointer;">
        </label>
        <label style="display:flex;align-items:center;justify-content:space-between;background:var(--bg-elevated);border:var(--border-width) solid var(--border);border-radius:var(--radius);padding:var(--space-12) var(--space-14);cursor:pointer;">
          <span style="font-size:var(--font-size-sm);font-weight:500;">Téléchargements Premium</span>
          <input type="checkbox" checked style="width:16px;height:16px;accent-color:var(--primary);cursor:pointer;">
        </label>
        <label style="display:flex;align-items:center;justify-content:space-between;background:var(--bg-elevated);border:var(--border-width) solid var(--border);border-radius:var(--radius);padding:var(--space-12) var(--space-14);cursor:pointer;">
          <span style="font-size:var(--font-size-sm);font-weight:500;">Avis / Commentaires</span>
          <input type="checkbox" checked style="width:16px;height:16px;accent-color:var(--primary);cursor:pointer;">
        </label>
        <label style="display:flex;align-items:center;justify-content:space-between;background:var(--bg-elevated);border:var(--border-width) solid var(--border);border-radius:var(--radius);padding:var(--space-12) var(--space-14);cursor:pointer;">
          <span style="font-size:var(--font-size-sm);font-weight:500;">Recommandations IA</span>
          <input type="checkbox" checked style="width:16px;height:16px;accent-color:var(--primary);cursor:pointer;">
        </label>
        <label style="display:flex;align-items:center;justify-content:space-between;background:var(--bg-elevated);border:var(--border-width) solid var(--border);border-radius:var(--radius);padding:var(--space-12) var(--space-14);cursor:pointer;">
          <span style="font-size:var(--font-size-sm);font-weight:500;">Publicités plan gratuit</span>
          <input type="checkbox" checked style="width:16px;height:16px;accent-color:var(--primary);cursor:pointer;">
        </label>
      </div>
    </div>
  </div>

  <div class="form-panel">
    <div class="form-panel-header"><i class="fas fa-video"></i><h3>Streaming vidéo</h3></div>
    <div class="form-panel-body">
      <div class="form-grid">
        <div>
          <label class="form-label">Qualité max (gratuit)</label>
          <select class="admin-select"><option>480p</option><option selected>720p</option></select>
        </div>
        <div>
          <label class="form-label">Qualité max (premium)</label>
          <select class="admin-select"><option>1080p</option><option selected>4K</option></select>
        </div>
        <div>
          <label class="form-label">Limite bande passante (gratuit)</label>
          <input type="text" class="admin-input" value="5 Mbps">
        </div>
        <div>
          <label class="form-label">Session max streaming</label>
          <input type="text" class="admin-input" value="6 heures">
        </div>
      </div>
    </div>
  </div>
</div>

<!-- PLANS -->
<div id="settings-plans" style="display:none;">
  <div class="form-panel">
    <div class="form-panel-header"><i class="fas fa-crown"></i><h3>Tarifs abonnements</h3></div>
    <div class="form-panel-body">
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:var(--space-18);">
        <div style="background:var(--bg-elevated);border:var(--border-width) solid var(--border);border-radius:var(--radius-lg);padding:var(--space-18);">
          <div style="display:flex;align-items:center;gap:var(--space-8);margin-bottom:14px;">
            <div style="width:10px;height:10px;border-radius:50%;background:var(--accent);"></div>
            <h4>Plan Gratuit</h4>
          </div>
          <div style="display:flex;flex-direction:column;gap:var(--space-10);">
            <div>
              <label class="form-label">Prix mensuel (€)</label>
              <input type="number" class="admin-input" value="0.00" step="0.01" min="0">
            </div>
          </div>
        </div>
        <div style="background:var(--bg-elevated);border:var(--border-width) solid var(--border);border-radius:var(--radius-lg);padding:var(--space-18);">
          <div style="display:flex;align-items:center;gap:var(--space-8);margin-bottom:14px;">
            <div style="width:10px;height:10px;border-radius:50%;background:var(--primary-light);"></div>
            <h4>Plan Basic</h4>
          </div>
          <div style="display:flex;flex-direction:column;gap:var(--space-10);">
            <div>
              <label class="form-label">Prix mensuel (€)</label>
              <input type="number" class="admin-input" value="4.99" step="0.01" min="0">
            </div>
            <div>
              <label class="form-label">ID Stripe</label>
              <input type="text" class="admin-input" placeholder="price_xxxxx" style="font-family:monospace;font-size:var(--font-size-xs);">
            </div>
          </div>
        </div>
        <div style="background:var(--bg-elevated);border:var(--border-width) solid var(--border);border-radius:var(--radius-lg);padding:var(--space-18);">
          <div style="display:flex;align-items:center;gap:var(--space-8);margin-bottom:14px;">
            <div style="width:10px;height:10px;border-radius:50%;background:var(--warning);"></div>
            <h4>Plan Premium</h4>
          </div>
          <div style="display:flex;flex-direction:column;gap:var(--space-10);">
            <div>
              <label class="form-label">Prix mensuel (€)</label>
              <input type="number" class="admin-input" value="9.99" step="0.01" min="0">
            </div>
            <div>
              <label class="form-label">ID Stripe</label>
              <input type="text" class="admin-input" placeholder="price_xxxxx" style="font-family:monospace;font-size:var(--font-size-xs);">
            </div>
          </div>
        </div>
        <div style="background:var(--bg-elevated);border:var(--border-width) solid var(--border);border-radius:var(--radius-lg);padding:var(--space-18);">
          <div style="display:flex;align-items:center;gap:var(--space-8);margin-bottom:14px;">
            <div style="width:10px;height:10px;border-radius:50%;background:var(--success);"></div>
            <h4>Plan Family</h4>
          </div>
          <div style="display:flex;flex-direction:column;gap:var(--space-10);">
            <div>
              <label class="form-label">Prix mensuel (€)</label>
              <input type="number" class="admin-input" value="14.99" step="0.01" min="0">
            </div>
            <div>
              <label class="form-label">ID Stripe</label>
              <input type="text" class="admin-input" placeholder="price_xxxxx" style="font-family:monospace;font-size:var(--font-size-xs);">
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>

  <div class="form-panel">
    <div class="form-panel-header"><i class="fab fa-stripe"></i><h3>Configuration Stripe</h3></div>
    <div class="form-panel-body">
      <div class="form-grid">
        <div>
          <label class="form-label">Clé publique</label>
          <input type="text" class="admin-input" placeholder="pk_live_..." style="font-family:monospace;font-size:var(--font-size-sm);">
        </div>
        <div>
          <label class="form-label">Mode</label>
          <select class="admin-select"><option>Test (sandbox)</option><option>Live (production)</option></select>
        </div>
      </div>
      <div class="form-hint" style="margin-top:10px;"><i class="fas fa-info-circle" style="color:var(--warning);"></i> Les clés secrètes sont configurées dans le fichier <code style="background:var(--bg-elevated);padding:var(--space-2) var(--space-6);border-radius:var(--radius-4);">.env</code></div>
    </div>
  </div>
</div>

<!-- EMAIL -->
<div id="settings-email" style="display:none;">
  <div class="form-panel">
    <div class="form-panel-header"><i class="fas fa-server"></i><h3>Serveur SMTP</h3></div>
    <div class="form-panel-body">
      <div class="form-grid">
        <div>
          <label class="form-label">Serveur SMTP</label>
          <input type="text" class="admin-input" placeholder="smtp.gmail.com">
        </div>
        <div>
          <label class="form-label">Port</label>
          <input type="number" class="admin-input" value="587">
        </div>
        <div>
          <label class="form-label">Nom d'expéditeur</label>
          <input type="text" class="admin-input" value="Mega Films">
        </div>
        <div>
          <label class="form-label">Email d'expéditeur</label>
          <input type="email" class="admin-input" id="settingsSenderEmail" placeholder="Adresse e-mail d'expéditeur">
        </div>
      </div>
      <div style="margin-top:14px;">
        <button class="btn btn-outline btn-sm" data-toast="Email de test envoyé !" data-toast-type="success">
          <i class="fas fa-paper-plane"></i> Tester l'envoi
        </button>
      </div>
      <div class="form-hint" style="margin-top:10px;"><i class="fas fa-info-circle" style="color:var(--warning);"></i> Mot de passe SMTP configuré dans <code style="background:var(--bg-elevated);padding:var(--space-2) var(--space-6);border-radius:var(--radius-4);">.env</code></div>
    </div>
  </div>
</div>

<!-- SÉCURITÉ -->
<div id="settings-security" style="display:none;">
  <div class="form-panel">
    <div class="form-panel-header"><i class="fas fa-lock"></i><h3>Politique de sécurité</h3></div>
    <div class="form-panel-body">
      <div class="form-grid">
        <div>
          <label class="form-label">Durée de session (heures)</label>
          <input type="number" class="admin-input" value="24" min="1">
        </div>
        <div>
          <label class="form-label">Tentatives avant blocage</label>
          <input type="number" class="admin-input" value="5" min="3">
        </div>
        <div>
          <label class="form-label">Durée blocage (minutes)</label>
          <input type="number" class="admin-input" value="30" min="5">
        </div>
        <div>
          <label class="form-label">Longueur min. mot de passe</label>
          <input type="number" class="admin-input" value="8" min="6">
        </div>
        <div>
          <label class="form-label">Rate limit API (req/min)</label>
          <input type="number" class="admin-input" value="60" min="10">
        </div>
        <div>
          <label class="form-label">Expiration JWT (heures)</label>
          <input type="number" class="admin-input" value="24" min="1">
        </div>
      </div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:var(--space-12);margin-top:14px;">
        <label style="display:flex;align-items:center;justify-content:space-between;padding:var(--space-10) var(--space-14);background:var(--bg-elevated);border:var(--border-width) solid var(--border);border-radius:var(--radius);cursor:pointer;">
          <span style="font-size:var(--font-size-sm);">Vérification email requise</span>
          <input type="checkbox" checked style="width:16px;height:16px;accent-color:var(--primary);cursor:pointer;">
        </label>
        <label style="display:flex;align-items:center;justify-content:space-between;padding:var(--space-10) var(--space-14);background:var(--bg-elevated);border:var(--border-width) solid var(--border);border-radius:var(--radius);cursor:pointer;">
          <span style="font-size:var(--font-size-sm);">HTTPS forcé</span>
          <input type="checkbox" checked style="width:16px;height:16px;accent-color:var(--primary);cursor:pointer;">
        </label>
        <label style="display:flex;align-items:center;justify-content:space-between;padding:var(--space-10) var(--space-14);background:var(--bg-elevated);border:var(--border-width) solid var(--border);border-radius:var(--radius);cursor:pointer;">
          <span style="font-size:var(--font-size-sm);">Protection CSRF</span>
          <input type="checkbox" checked style="width:16px;height:16px;accent-color:var(--primary);cursor:pointer;">
        </label>
        <label style="display:flex;align-items:center;justify-content:space-between;padding:var(--space-10) var(--space-14);background:var(--bg-elevated);border:var(--border-width) solid var(--border);border-radius:var(--radius);cursor:pointer;">
          <span style="font-size:var(--font-size-sm);">Double authentification (2FA)</span>
          <input type="checkbox" style="width:16px;height:16px;accent-color:var(--primary);cursor:pointer;">
        </label>
      </div>
    </div>
  </div>
</div>

<!-- BASE DE DONNÉES -->
<div id="settings-database" style="display:none;">
  <div class="form-panel">
    <div class="form-panel-header"><i class="fas fa-database"></i><h3>État de la base de données</h3></div>
    <div class="form-panel-body">
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:var(--space-14);margin-bottom:20px;">
        <div style="background:var(--bg-elevated);border:var(--border-width) solid var(--border);border-radius:var(--radius);padding:var(--space-18);text-align:center;">
          <div style="font-size:var(--font-size-2xl);font-weight:800;font-family:var(--font-display);color:var(--primary-light);" id="dbUsersCount">0</div>
          <div style="font-size:var(--font-size-xs);color:var(--text-muted);margin-top:4px;">Utilisateurs</div>
        </div>
        <div style="background:var(--bg-elevated);border:var(--border-width) solid var(--border);border-radius:var(--radius);padding:var(--space-18);text-align:center;">
          <div style="font-size:var(--font-size-2xl);font-weight:800;font-family:var(--font-display);color:var(--accent);" id="dbMoviesCount">0</div>
          <div style="font-size:var(--font-size-xs);color:var(--text-muted);margin-top:4px;">Films</div>
        </div>
        <div style="background:var(--bg-elevated);border:var(--border-width) solid var(--border);border-radius:var(--radius);padding:var(--space-18);text-align:center;">
          <div style="font-size:var(--font-size-2xl);font-weight:800;font-family:var(--font-display);color:var(--warning);" id="dbTracksCount">0</div>
          <div style="font-size:var(--font-size-xs);color:var(--text-muted);margin-top:4px;">Pistes</div>
        </div>
        <div style="background:var(--bg-elevated);border:var(--border-width) solid var(--border);border-radius:var(--radius);padding:var(--space-18);text-align:center;">
          <div style="font-size:var(--font-size-2xl);font-weight:800;font-family:var(--font-display);color:var(--success);" id="dbReviewsCount">0</div>
          <div style="font-size:var(--font-size-xs);color:var(--text-muted);margin-top:4px;">Avis</div>
        </div>
      </div>

      <div style="display:flex;gap:var(--space-10);flex-wrap:wrap;">
        <button class="btn btn-outline btn-sm" data-toast="Cache vidé !" data-toast-type="success">
          <i class="fas fa-broom"></i> Vider le cache
        </button>
        <button class="btn btn-outline btn-sm" data-toast="Base de données optimisée !" data-toast-type="success">
          <i class="fas fa-bolt"></i> Optimiser la DB
        </button>
        <button class="btn btn-danger btn-sm" data-confirm-action="Supprimer les données orphelines ?" data-success-message="Nettoyage effectué" data-success-type="success">
          <i class="fas fa-trash-alt"></i> Nettoyer orphelins
        </button>
      </div>
    </div>
  </div>
</div>

</div>${adminClose}`;

export async function mount(ctx: PageContext): Promise<(() => void) | void> {
  document.title = 'Paramètres — Mega Films';
  ctx.root.innerHTML = HTML;
  return mountPage(ctx);
}
