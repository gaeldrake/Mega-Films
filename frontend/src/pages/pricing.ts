/**
 * Page SPA `pricing` : markup repris à l'identique de l'ancien
 * `frontend/pricing.html`, logique dans `../pricing-page.ts` (chargée paresseusement).
 */

import { mountPage } from "../pricing-page";
import type { PageContext } from "../router";

const HTML = `<section class="pricing-section">
    <div class="container">
        <div class="section-header">
            <h2>Choisissez votre <span class="gradient-text">Plan</span></h2>
            <p>Commencez gratuitement ou passez à Premium pour une expérience complète</p>
        </div>

        <!-- Current Plan Banner -->
        <div style="background:var(--bg-card);border:var(--border-width) solid var(--border);border-radius:var(--radius);padding:var(--space-20) var(--space-24);margin-bottom:40px;display:none;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:var(--space-16);max-width:1000px;margin-left:auto;margin-right:auto;" id="currentPlanBanner">
            <div>
                <div style="font-weight:700;">Votre plan actuel : <span id="currentPlanName"></span></div>
                <div style="color:var(--text-muted);font-size:var(--font-size-sm);display:none;" id="subscriptionExpiry"></div>
            </div>
            <button class="btn btn-outline btn-sm" id="cancelSubscriptionBtn" style="display:none;">Annuler l'abonnement</button>
        </div>

        <div class="pricing-grid">
            <!-- FREE -->
            <div class="pricing-card">
                <div class="pricing-icon"><i class="fas fa-gift"></i></div>
                <h3>Gratuit</h3>
                <p style="color:var(--text-secondary)">Idéal pour découvrir</p>
                <div class="price">0€<span>/ mois</span><small>Aucun engagement</small></div>
                <ul class="pricing-features">
                    <li><i class="fas fa-check"></i> Streaming films & séries (limité)</li>
                    <li><i class="fas fa-check"></i> Écoute musique avec publicités</li>
                    <li><i class="fas fa-check"></i> Qualité HD (720p)</li>
                    <li><i class="fas fa-check"></i> 1 écran simultané</li>
                    <li><i class="fas fa-times"></i> Téléchargement hors-ligne</li>
                    <li><i class="fas fa-times"></i> Contenus exclusifs</li>
                    <li><i class="fas fa-times"></i> Sans publicité</li>
                    <li><i class="fas fa-times"></i> Qualité 4K / HDR</li>
                </ul>
                <a href="/auth/login" class="btn btn-outline" style="width:100%;justify-content:center;display:none;" id="planFreeAnon">Commencer Gratuitement</a>
                <span class="btn btn-success" style="width:100%;justify-content:center;cursor:default;display:none;" id="planFreeCurrent"><i class="fas fa-check"></i> Plan actuel</span>
            </div>

            <!-- PREMIUM -->
            <div class="pricing-card featured">
                <div class="pricing-icon"><i class="fas fa-crown"></i></div>
                <h3>Premium</h3>
                <p style="color:var(--text-secondary)">Le plus populaire</p>
                <div class="price">9.99€<span>/ mois</span><small>Annulation à tout moment</small></div>
                <ul class="pricing-features">
                    <li><i class="fas fa-check"></i> Streaming illimité films & séries</li>
                    <li><i class="fas fa-check"></i> Écoute musique sans publicité</li>
                    <li><i class="fas fa-check"></i> Qualité 4K Ultra HD + HDR</li>
                    <li><i class="fas fa-check"></i> 4 écrans simultanés</li>
                    <li><i class="fas fa-check"></i> Téléchargement illimité</li>
                    <li><i class="fas fa-check"></i> Contenus exclusifs</li>
                    <li><i class="fas fa-check"></i> Sans aucune publicité</li>
                    <li><i class="fas fa-check"></i> Avant-premières</li>
                </ul>
                <span class="btn btn-success" style="width:100%;justify-content:center;cursor:default;display:none;" id="planPremiumCurrent"><i class="fas fa-check"></i> Plan actuel</span>
                <button class="btn btn-primary" style="width:100%;justify-content:center;display:none;" data-plan="premium" id="planPremiumBtn">
                    <i class="fas fa-crown"></i> Choisir Premium
                </button>
            </div>

            <!-- FAMILY -->
            <div class="pricing-card">
                <div class="pricing-icon"><i class="fas fa-users"></i></div>
                <h3>Famille</h3>
                <p style="color:var(--text-secondary)">Pour toute la famille</p>
                <div class="price">14.99€<span>/ mois</span><small>Jusqu'à 6 profils</small></div>
                <ul class="pricing-features">
                    <li><i class="fas fa-check"></i> Tout le contenu Premium</li>
                    <li><i class="fas fa-check"></i> 6 profils personnalisés</li>
                    <li><i class="fas fa-check"></i> 6 écrans simultanés</li>
                    <li><i class="fas fa-check"></i> Contrôle parental</li>
                    <li><i class="fas fa-check"></i> Profils enfants</li>
                    <li><i class="fas fa-check"></i> Audio Dolby Atmos</li>
                    <li><i class="fas fa-check"></i> Support prioritaire</li>
                    <li><i class="fas fa-check"></i> Partage de compte</li>
                </ul>
                <span class="btn btn-success" style="width:100%;justify-content:center;cursor:default;display:none;" id="planFamilyCurrent"><i class="fas fa-check"></i> Plan actuel</span>
                <button class="btn btn-outline" style="width:100%;justify-content:center;display:none;" data-plan="family" id="planFamilyBtn">
                    <i class="fas fa-users"></i> Choisir Famille
                </button>
            </div>
        </div>

        <!-- Comparison Table -->
        <div style="margin-top:80px;">
            <div class="section-header">
                <h2>Comparaison <span class="gradient-text">détaillée</span></h2>
            </div>
            <div class="comparison-table">
                <table>
                    <thead>
                        <tr>
                            <th>Fonctionnalité</th>
                            <th><div class="plan-header free"><i class="fas fa-gift"></i>Gratuit</div></th>
                            <th><div class="plan-header premium"><i class="fas fa-crown"></i>Premium</div></th>
                            <th><div class="plan-header premium"><i class="fas fa-users"></i>Famille</div></th>
                        </tr>
                    </thead>
                    <tbody>
                        <tr><td>Catalogue films & séries</td><td>Limité</td><td>Complet</td><td>Complet</td></tr>
                        <tr><td>Musique</td><td>Avec pubs</td><td>Sans pub</td><td>Sans pub</td></tr>
                        <tr><td>Qualité vidéo max</td><td>720p</td><td>4K HDR</td><td>4K HDR</td></tr>
                        <tr><td>Téléchargement</td><td><i class="fas fa-times text-danger"></i></td><td><i class="fas fa-check text-success"></i></td><td><i class="fas fa-check text-success"></i></td></tr>
                        <tr><td>Publicités</td><td>Oui</td><td>Non</td><td>Non</td></tr>
                        <tr><td>Écrans simultanés</td><td>1</td><td>4</td><td>6</td></tr>
                        <tr><td>Profils</td><td>1</td><td>1</td><td>6</td></tr>
                        <tr><td>Contrôle parental</td><td><i class="fas fa-times text-danger"></i></td><td><i class="fas fa-times text-danger"></i></td><td><i class="fas fa-check text-success"></i></td></tr>
                        <tr><td>Audio Dolby Atmos</td><td><i class="fas fa-times text-danger"></i></td><td><i class="fas fa-check text-success"></i></td><td><i class="fas fa-check text-success"></i></td></tr>
                        <tr><td>Support</td><td>Standard</td><td>Prioritaire</td><td>VIP</td></tr>
                        <tr><td><strong>Prix</strong></td><td><strong>0€</strong></td><td><strong>9.99€/mois</strong></td><td><strong>14.99€/mois</strong></td></tr>
                    </tbody>
                </table>
            </div>
        </div>

        <!-- FAQ -->
        <div style="max-width:700px;margin:var(--space-80) auto 0;">
            <h3 style="text-align:center;margin-bottom:32px;font-size:var(--font-size-xl);">Questions Fréquentes</h3>
            <div id="faqList">
                <div class="faq-item" style="background:var(--bg-card);border:var(--border-width) solid var(--border);border-radius:var(--radius);margin-bottom:12px;overflow:hidden;">
                    <button class="faq-toggle" style="width:100%;padding:var(--space-20) var(--space-24);background:none;border:none;color:var(--text-primary);font-size:var(--font-size-base);font-weight:600;display:flex;justify-content:space-between;align-items:center;cursor:pointer;">
                        Puis-je regarder gratuitement ?
                        <i class="fas fa-chevron-down" style="transition:transform 0.3s;"></i>
                    </button>
                    <div class="faq-content" style="max-height:0;overflow:hidden;transition:max-height 0.3s ease;">
                        <p style="padding:0 var(--space-24) var(--space-20);color:var(--text-secondary);line-height:1.7;">Oui ! Mega Films propose un large catalogue gratuit avec publicités. Vous pouvez regarder des films, séries et écouter de la musique sans payer.</p>
                    </div>
                </div>
                <div class="faq-item" style="background:var(--bg-card);border:var(--border-width) solid var(--border);border-radius:var(--radius);margin-bottom:12px;overflow:hidden;">
                    <button class="faq-toggle" style="width:100%;padding:var(--space-20) var(--space-24);background:none;border:none;color:var(--text-primary);font-size:var(--font-size-base);font-weight:600;display:flex;justify-content:space-between;align-items:center;cursor:pointer;">
                        Comment annuler mon abonnement ?
                        <i class="fas fa-chevron-down" style="transition:transform 0.3s;"></i>
                    </button>
                    <div class="faq-content" style="max-height:0;overflow:hidden;transition:max-height 0.3s ease;">
                        <p style="padding:0 var(--space-24) var(--space-20);color:var(--text-secondary);line-height:1.7;">Vous pouvez annuler à tout moment depuis votre profil. Aucuns frais d'annulation ne sont appliqués. Vous conservez l'accès jusqu'à la fin de la période payée.</p>
                    </div>
                </div>
                <div class="faq-item" style="background:var(--bg-card);border:var(--border-width) solid var(--border);border-radius:var(--radius);margin-bottom:12px;overflow:hidden;">
                    <button class="faq-toggle" style="width:100%;padding:var(--space-20) var(--space-24);background:none;border:none;color:var(--text-primary);font-size:var(--font-size-base);font-weight:600;display:flex;justify-content:space-between;align-items:center;cursor:pointer;">
                        Puis-je télécharger des contenus ?
                        <i class="fas fa-chevron-down" style="transition:transform 0.3s;"></i>
                    </button>
                    <div class="faq-content" style="max-height:0;overflow:hidden;transition:max-height 0.3s ease;">
                        <p style="padding:0 var(--space-24) var(--space-20);color:var(--text-secondary);line-height:1.7;">Le téléchargement est disponible exclusivement pour les abonnés Premium et Famille. Vous pouvez télécharger films, séries et musiques pour les regarder hors connexion.</p>
                    </div>
                </div>
                <div class="faq-item" style="background:var(--bg-card);border:var(--border-width) solid var(--border);border-radius:var(--radius);margin-bottom:12px;overflow:hidden;">
                    <button class="faq-toggle" style="width:100%;padding:var(--space-20) var(--space-24);background:none;border:none;color:var(--text-primary);font-size:var(--font-size-base);font-weight:600;display:flex;justify-content:space-between;align-items:center;cursor:pointer;">
                        Sur quels appareils puis-je regarder ?
                        <i class="fas fa-chevron-down" style="transition:transform 0.3s;"></i>
                    </button>
                    <div class="faq-content" style="max-height:0;overflow:hidden;transition:max-height 0.3s ease;">
                        <p style="padding:0 var(--space-24) var(--space-20);color:var(--text-secondary);line-height:1.7;">Mega Films est disponible sur navigateur web, smartphone (iOS/Android), tablette, Smart TV, PlayStation, Xbox, et plus encore.</p>
                    </div>
                </div>
                <div class="faq-item" style="background:var(--bg-card);border:var(--border-width) solid var(--border);border-radius:var(--radius);margin-bottom:12px;overflow:hidden;">
                    <button class="faq-toggle" style="width:100%;padding:var(--space-20) var(--space-24);background:none;border:none;color:var(--text-primary);font-size:var(--font-size-base);font-weight:600;display:flex;justify-content:space-between;align-items:center;cursor:pointer;">
                        Y a-t-il un engagement ?
                        <i class="fas fa-chevron-down" style="transition:transform 0.3s;"></i>
                    </button>
                    <div class="faq-content" style="max-height:0;overflow:hidden;transition:max-height 0.3s ease;">
                        <p style="padding:0 var(--space-24) var(--space-20);color:var(--text-secondary);line-height:1.7;">Non, aucun engagement. Vous pouvez annuler votre abonnement à tout moment, sans frais supplémentaires.</p>
                    </div>
                </div>
            </div>
        </div>
    </div>
</section>`;

export async function mount(ctx: PageContext): Promise<(() => void) | void> {
  document.title = 'Abonnements - Mega Films';
  ctx.root.innerHTML = HTML;
  return mountPage(ctx);
}
