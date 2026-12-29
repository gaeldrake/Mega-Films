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

const frontendDir: string = fileURLToPath(new URL(".", import.meta.url));

const siteNav: string = readFileSync(new URL("./partials/site-nav.html", import.meta.url), "utf8");
const siteFooter: string = readFileSync(new URL("./partials/site-footer.html", import.meta.url), "utf8");
const adminOpen: string = readFileSync(new URL("./partials/admin-open.html", import.meta.url), "utf8");
const adminClose: string = readFileSync(new URL("./partials/admin-close.html", import.meta.url), "utf8");

const notFoundRaw: string = readFileSync(new URL("./not-found.html", import.meta.url), "utf8");
const notFoundHtml: string = notFoundRaw
  .replaceAll("<!-- @include:site-nav -->", siteNav)
  .replaceAll("<!-- @include:site-footer -->", siteFooter)
  .replaceAll("<!-- @include:admin-open -->", adminOpen)
  .replaceAll("<!-- @include:admin-close -->", adminClose);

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
/**
 * URL de page inconnue (ni route migrée, ni asset, ni préfixe proxy) :
 * servie par la page 404 frontend, comme l'ancien errors/404.html.
 * En production, l'hébergeur doit appliquer le même fallback vers
 * notFound.html (voir README).
 */
function isUnknownPage(req: { method?: string; url?: string }): boolean {
  if (req.method !== "GET" || !req.url) return false;
  const path: string = req.url.split("?")[0];
  if (exactRoutes[path] || exactRoutes[path.replace(/\/$/, "")]) return false;
  if (/^\/movie\/[^/]+$/.test(path)) return false;
  if (/^\/auth\/(reset-password|verify)\/[^/]+$/.test(path)) return false;
  if (
    path.startsWith("/api/") ||
    path.startsWith("/auth/api/") ||
    path.startsWith("/static/") ||
    path.startsWith("/src/") ||
    path.startsWith("/@") ||
    path.startsWith("/node_modules/")
  ) {
    return false;
  }
  const lastSegment: string = path.slice(path.lastIndexOf("/") + 1);
  return !lastSegment.includes(".");
}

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
      server.middlewares.use((req, res, next) => {
        req.url = rewrite(req.url);
        if (isUnknownPage(req)) {
          res.statusCode = 404;
          res.setHeader("Content-Type", "text/html; charset=utf-8");
          res.end(notFoundHtml);
          return;
        }
        next();
      });
    },
    configurePreviewServer(server) {
      server.middlewares.use((req, res, next) => {
        req.url = rewrite(req.url);
        if (isUnknownPage(req)) {
          res.statusCode = 404;
          res.setHeader("Content-Type", "text/html; charset=utf-8");
          res.end(notFoundHtml);
          return;
        }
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
        index: fileURLToPath(new URL("./index.html", import.meta.url)),
        movies: fileURLToPath(new URL("./movies.html", import.meta.url)),
        music: fileURLToPath(new URL("./music.html", import.meta.url)),
        pricing: fileURLToPath(new URL("./pricing.html", import.meta.url)),
        login: fileURLToPath(new URL("./login.html", import.meta.url)),
        resetPassword: fileURLToPath(new URL("./reset-password.html", import.meta.url)),
        verifyEmail: fileURLToPath(new URL("./verify-email.html", import.meta.url)),
        profile: fileURLToPath(new URL("./profile.html", import.meta.url)),
        player: fileURLToPath(new URL("./player.html", import.meta.url)),
        adminDashboard: fileURLToPath(new URL("./admin/dashboard.html", import.meta.url)),
        adminMovies: fileURLToPath(new URL("./admin/movies.html", import.meta.url)),
        adminAddMovie: fileURLToPath(new URL("./admin/add-movie.html", import.meta.url)),
        adminMusic: fileURLToPath(new URL("./admin/music.html", import.meta.url)),
        adminAddTrack: fileURLToPath(new URL("./admin/add-track.html", import.meta.url)),
        adminUsers: fileURLToPath(new URL("./admin/users.html", import.meta.url)),
        adminStats: fileURLToPath(new URL("./admin/stats.html", import.meta.url)),
        adminSettings: fileURLToPath(new URL("./admin/settings.html", import.meta.url)),
        notFound: fileURLToPath(new URL("./not-found.html", import.meta.url)),
      },
    },
  },
});
