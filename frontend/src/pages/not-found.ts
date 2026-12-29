/**
 * Page 404 du routeur SPA — même contenu que l'ancien
 * `errors/404.html` (repris dans not-found.html pendant la phase
 * multi-pages, désormais rendu dans le shell SPA sans recharger).
 */

import type { PageContext } from "../router";

const NOT_FOUND_HTML = `
<section style="min-height:80vh;display:flex;align-items:center;justify-content:center;text-align:center;padding:120px 24px;">
    <div>
        <div style="font-size:8rem;font-weight:900;background:var(--gradient-primary);-webkit-background-clip:text;-webkit-text-fill-color:transparent;line-height:1;">404</div>
        <h2 style="font-size:1.8rem;margin:16px 0;">Page non trouvée</h2>
        <p style="color:var(--text-secondary);margin-bottom:32px;max-width:400px;margin-left:auto;margin-right:auto;">
            Oups ! La page que vous recherchez n'existe pas ou a été déplacée.
        </p>
        <div style="display:flex;gap:12px;justify-content:center;flex-wrap:wrap;">
            <a href="/" class="btn btn-primary"><i class="fas fa-home"></i> Accueil</a>
            <a href="/movies" class="btn btn-outline"><i class="fas fa-film"></i> Films</a>
            <a href="/music" class="btn btn-outline"><i class="fas fa-music"></i> Musique</a>
        </div>
    </div>
</section>`;

export async function mount(ctx: PageContext): Promise<void> {
  document.title = "Page non trouvée - Gasape films";
  ctx.root.innerHTML = NOT_FOUND_HTML;
}
