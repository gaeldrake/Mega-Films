/**
 * Page 404 du routeur SPA — même contenu que l'ancien
 * `errors/404.html` (repris dans not-found.html pendant la phase
 * multi-pages, désormais rendu dans le shell SPA sans recharger).
 */

import type { PageContext } from "../router";

const NOT_FOUND_HTML = `
<section style="min-height:80vh;display:flex;align-items:center;justify-content:center;text-align:center;padding:120px var(--space-24);">
    <div>
        <div style="font-size:var(--font-size-4xl);font-weight:900;background:var(--gradient-primary);-webkit-background-clip:text;-webkit-text-fill-color:transparent;line-height:1;">404</div>
        <h2 style="font-size:var(--font-size-2xl);margin:var(--space-16) 0;">Page non trouvée</h2>
        <p style="color:var(--text-secondary);margin-bottom:32px;max-width:400px;margin-left:auto;margin-right:auto;">
            Oups ! La page que vous recherchez n'existe pas ou a été déplacée.
        </p>
        <div style="display:flex;gap:var(--space-12);justify-content:center;flex-wrap:wrap;">
            <a href="/" class="btn btn-primary"><i class="fas fa-home"></i> Accueil</a>
            <a href="/movies" class="btn btn-outline"><i class="fas fa-film"></i> Films</a>
            <a href="/music" class="btn btn-outline"><i class="fas fa-music"></i> Musique</a>
        </div>
    </div>
</section>`;

export async function mount(ctx: PageContext): Promise<void> {
  document.title = "Page non trouvée - Mega Films";
  ctx.root.innerHTML = NOT_FOUND_HTML;
}
