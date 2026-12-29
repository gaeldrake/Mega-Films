/**
 * Boot de la SPA : shell persistant chargé une seule fois
 * (configuration CSRF + utilisateur courant en cache), puis le
 * routeur prend le relais. La barre de navigation, le pied de page
 * et le mini-lecteur ne sont jamais démontés ensuite.
 */

import { initGlobalShell, setSpaMode } from "./app";
import { startRouter } from "./router";
import { loadPublicShell } from "./shell";
import "./navbar";

setSpaMode();
await loadPublicShell();
initGlobalShell();
startRouter();
