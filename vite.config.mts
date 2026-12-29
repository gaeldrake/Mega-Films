/**
 * Configuration Vite — frontend séparé (HTML/CSS/TypeScript dans frontend/),
 * backend Flask en API JSON uniquement.
 *
 * Mode multi-pages : chaque page migrée est un fichier HTML à la racine
 * `frontend/` déclaré dans `rollupOptions.input` (ici uniquement
 * `movies.html` → URL publique `/movies`). Les pages Jinja de Flask
 * restent en place tant que leur remplacement n'est pas validé.
 *
 * Le proxy dev/preview relaie vers Flask sur http://localhost:5000 :
 * - /api        : API JSON (films, musique, utilisateurs, admin…)
 * - /auth/api   : authentification JSON (/auth/api/me, /login…)
 * - /static     : CSS, bundles historiques et uploads servis par Flask
 */

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { defineConfig, type Plugin } from "vite";

const frontendDir: string = fileURLToPath(new URL("./frontend", import.meta.url));

const siteNav: string = readFileSync(new URL("./frontend/partials/site-nav.html", import.meta.url), "utf8");
const siteFooter: string = readFileSync(new URL("./frontend/partials/site-footer.html", import.meta.url), "utf8");
const adminOpen: string = readFileSync(new URL("./frontend/partials/admin-open.html", import.meta.url), "utf8");
const adminClose: string = readFileSync(new URL("./frontend/partials/admin-close.html", import.meta.url), "utf8");

/** URL publique → fichier HTML migré (None = servi tel quel par Vite/Flask). */
const exactRoutes: Record<string, string> = {
  "/": "/index.html",
  "/movies": "/movies.html",
  "/music": "/music.html",
  "/pricing": "/pricing.html",
  "/profile": "/profile.html",
  "/auth/login": "/login.html",
  "/admin": "/admin/dashboard.html",
  "/admin/": "/admin/dashboard.html",
  "/admin/movies": "/admin/movies.html",
  "/admin/movies/add": "/admin/add-movie.html",
  "/admin/music": "/admin/music.html",
  "/admin/music/add": "/admin/add-track.html",
  "/admin/users": "/admin/users.html",
  "/admin/stats": "/admin/stats.html",
  "/admin/settings": "/admin/settings.html",
};
const backendProxyTarget = "http://localhost:5000" as const;

const proxy = {
  "/api": backendProxyTarget,
  "/auth/api": backendProxyTarget,
  "/static": backendProxyTarget,
} as const;

/**
 * Sert la page migrée sous sa vraie URL publique `/movies`
 * (le fichier source est `frontend/movies.html`, servi par Vite
 * sous `/movies.html`).
 */
function moviesPageUrlRewrite(): Plugin {
  const rewrite = (url: string | undefined): string | undefined => {
    if (!url) return url;
    const queryStart: number = url.indexOf("?");
    const path: string = queryStart === -1 ? url : url.slice(0, queryStart);
    const query: string = queryStart === -1 ? "" : url.slice(queryStart);
    const exact: string | undefined = exactRoutes[path] ?? exactRoutes[path.replace(/\/$/, "")];
    if (exact) return `${exact}${query}`;
    if (/^\/movie\/[^/]+$/.test(path)) return `/player.html${query}`;
    if (/^\/auth\/reset-password\/[^/]+$/.test(path)) return `/reset-password.html${query}`;
    if (/^\/auth\/verify\/[^/]+$/.test(path)) return `/verify-email.html${query}`;
    return url;
  };

  return {
    name: "frontend-pages",
    transformIndexHtml(html) {
      return html
        .replaceAll("<!-- @include:site-nav -->", siteNav)
        .replaceAll("<!-- @include:site-footer -->", siteFooter)
        .replaceAll("<!-- @include:admin-open -->", adminOpen)
        .replaceAll("<!-- @include:admin-close -->", adminClose);
    },
    configureServer(server) {
      server.middlewares.use((req, _res, next) => {
        req.url = rewrite(req.url);
        next();
      });
    },
    configurePreviewServer(server) {
      server.middlewares.use((req, _res, next) => {
        req.url = rewrite(req.url);
        next();
      });
    },
  };
}

export default defineConfig({
  root: frontendDir,
  base: "/",
  appType: "mpa",
  plugins: [moviesPageUrlRewrite()],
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
        index: fileURLToPath(new URL("./frontend/index.html", import.meta.url)),
        movies: fileURLToPath(new URL("./frontend/movies.html", import.meta.url)),
        music: fileURLToPath(new URL("./frontend/music.html", import.meta.url)),
        pricing: fileURLToPath(new URL("./frontend/pricing.html", import.meta.url)),
        login: fileURLToPath(new URL("./frontend/login.html", import.meta.url)),
        resetPassword: fileURLToPath(new URL("./frontend/reset-password.html", import.meta.url)),
        verifyEmail: fileURLToPath(new URL("./frontend/verify-email.html", import.meta.url)),
        profile: fileURLToPath(new URL("./frontend/profile.html", import.meta.url)),
        player: fileURLToPath(new URL("./frontend/player.html", import.meta.url)),
        adminDashboard: fileURLToPath(new URL("./frontend/admin/dashboard.html", import.meta.url)),
        adminMovies: fileURLToPath(new URL("./frontend/admin/movies.html", import.meta.url)),
        adminAddMovie: fileURLToPath(new URL("./frontend/admin/add-movie.html", import.meta.url)),
        adminMusic: fileURLToPath(new URL("./frontend/admin/music.html", import.meta.url)),
        adminAddTrack: fileURLToPath(new URL("./frontend/admin/add-track.html", import.meta.url)),
        adminUsers: fileURLToPath(new URL("./frontend/admin/users.html", import.meta.url)),
        adminStats: fileURLToPath(new URL("./frontend/admin/stats.html", import.meta.url)),
        adminSettings: fileURLToPath(new URL("./frontend/admin/settings.html", import.meta.url)),
      },
    },
  },
});
