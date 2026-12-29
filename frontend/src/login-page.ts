/**
 * Page `/auth/login` migrée. Le shell charge d'abord le jeton CSRF (les
 * formulaires API en ont besoin avec cookie) ; si l'utilisateur est déjà
 * connecté, la route Flask redirigeait vers `/` — même comportement ici.
 * Toute la logique des onglets/formulaires reste celle de login.ts,
 * initialisée par app.ts.
 */

import { loadPublicShell } from "./shell";
import type { UserPrivate } from "./types/api";
import "./navbar";

const currentUser: UserPrivate | null = await loadPublicShell();
if (currentUser) {
  window.location.replace("/");
} else {
  await import("./app");
}
