/**
 * Configuration Vite — frontend SPA séparé (HTML/CSS/TypeScript dans
 * frontend/), backend Flask en API JSON uniquement.
 *
 * Mode SPA : un seul `index.html` (shell persistant : navbar, pied de
 * page, mini-lecteur) ; le routeur TypeScript (`src/router.ts`) rend
 * chaque page dans `#app` à la demande (`import()` paresseux), sans
 * rechargement. `appType: "spa"` fait servir `index.html` pour toute
 * URL inconnue en dev/preview — en production, l'hébergeur doit
 * appliquer le même repli (voir `public/_redirects`, `vercel.json`
 * et le README, section hébergement).
 *
 * Le proxy dev/preview relaie vers Flask sur http://localhost:5000 :
 * - /api        : API JSON (films, musique, utilisateurs, admin…)
 * - /auth/api   : authentification JSON (/auth/api/me, /login…)
 * - /static     : CSS, bundles historiques et uploads servis par Flask
 */

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { defineConfig, type Plugin } from "vite";

const frontendDir: string = fileURLToPath(new URL(".", import.meta.url));

const siteNav: string = readFileSync(new URL("./partials/site-nav.html", import.meta.url), "utf8");
const siteFooter: string = readFileSync(
  new URL("./partials/site-footer.html", import.meta.url),
  "utf8",
);

const backendProxyTarget = "http://localhost:5000" as const;

const proxy = {
  "/api": backendProxyTarget,
  "/auth/api": backendProxyTarget,
  "/static": backendProxyTarget,
} as const;

/** Étend les includes du shell (`index.html`) au moment du service/build. */
function shellIncludes(): Plugin {
  return {
    name: "frontend-shell-includes",
    transformIndexHtml(html) {
      return html
        .replaceAll("<!-- @include:site-nav -->", siteNav)
        .replaceAll("<!-- @include:site-footer -->", siteFooter);
    },
  };
}

export default defineConfig({
  root: frontendDir,
  base: "/",
  appType: "spa",
  plugins: [shellIncludes()],
  server: {
    host: "0.0.0.0",
    port: 5173,
    allowedHosts: true,
    proxy,
  },
  preview: {
    host: "0.0.0.0",
    port: 4173,
    allowedHosts: true,
    proxy,
  },
  build: {
    outDir: "dist",
    target: "esnext",
    rollupOptions: {
      input: {
        index: fileURLToPath(new URL("./index.html", import.meta.url)),
      },
    },
  },
});
