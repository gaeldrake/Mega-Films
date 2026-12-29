/**
 * Admin — Paramètres (`/admin/settings`) : formulaire statique fidèle au
 * template Jinja (les champs sont inertes : aucune persistance n'existe),
 * onglets et toasts gérés par admin.ts, compteurs de l'onglet base de
 * données via `GET /api/admin/settings`.
 */

import { initAdminPage } from "./admin";
import { api, errorMessage } from "./api";
import { byId } from "./dom";
import { spaNavigate, spaReload } from "./nav";
import type { PageContext } from "./router";

let activeSignal: AbortSignal | undefined;
import { guardAdminUser, setTextById, setVisibleById } from "./shell";
import type { AdminSettingsResponse } from "./types/api";

function showAdminError(error: unknown): void {
  setVisibleById("adminLoading", false);
  setTextById("adminErrorMessage", errorMessage(error, "Impossible de charger les données."));
  setVisibleById("adminError", true);
}

export async function mountPage(ctx: PageContext): Promise<(() => void) | void> {
  activeSignal = ctx.signal;
  const admin = ctx.user;
  if (!guardAdminUser(admin)) return;
  const cleanupAdmin: () => void = initAdminPage(ctx.signal);
  byId("adminRetryBtn")?.addEventListener("click", () => {
    spaReload();
  });
  if (admin) {
    try {
      const response: AdminSettingsResponse = await api.get<AdminSettingsResponse>(
        "/api/admin/settings",
        activeSignal,
      );
      setTextById("dbUsersCount", String(response.data.users));
      setTextById("dbMoviesCount", String(response.data.movies));
      setTextById("dbTracksCount", String(response.data.tracks));
      setTextById("dbReviewsCount", String(response.data.reviews));
      const contactInput: HTMLInputElement | null = byId<HTMLInputElement>("settingsContactEmail");
      if (contactInput) contactInput.value = response.data.contact_email ?? "";
      const senderInput: HTMLInputElement | null = byId<HTMLInputElement>("settingsSenderEmail");
      if (senderInput) senderInput.value = response.data.mail_default_sender ?? "";
      setVisibleById("adminLoading", false);
      setVisibleById("adminContent", true);
    } catch (error) {
      showAdminError(error);
    }
  }
  return cleanupAdmin;
}
