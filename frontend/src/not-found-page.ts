/**
 * Page 404 frontend — l'ancien `errors/404.html` Jinja extendait
 * `base.html` : shell public complet + app (thème, recherche,
 * notifications, mini-lecteur) comme les autres pages publiques.
 */

import { loadPublicShell } from "./shell";
import "./navbar";

await loadPublicShell();
await import("./app");
