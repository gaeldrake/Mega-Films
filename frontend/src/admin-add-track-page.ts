/**
 * Admin — Ajouter une piste (`/admin/music/add`) : suggestions d'artistes
 * via `GET /api/music/artists`, création via `POST /api/music/tracks`
 * (multipart, mêmes noms de champs que le formulaire Flask). L'aperçu
 * pochette et l'indice de durée sont déjà gérés par admin.ts.
 */

import "./admin";
import { apiUrl, api, errorMessage, getCsrfToken } from "./api";
import { byId } from "./dom";
import { loadAdminShell, setTextById, setVisibleById } from "./shell";
import type { Artist, ArtistsResponse } from "./types/api";

function inputValue(id: string): string {
  return byId<HTMLInputElement>(id)?.value ?? "";
}

async function loadArtistSuggestions(): Promise<void> {
  const datalist: HTMLElement | null = byId("artists-list");
  if (!datalist) return;
  try {
    const names: string[] = [];
    for (let page = 1; page <= 5; page += 1) {
      const response: ArtistsResponse = await api.get<ArtistsResponse>(
        `/api/music/artists?page=${page}`,
      );
      if (response.data.length === 0) break;
      for (const artist of response.data) names.push(artist.name);
      if (response.data.length < 20) break;
    }
    datalist.innerHTML = names
      .map((name: string) => `<option value="${name.replace(/"/g, "&quot;")}">`)
      .join("");
  } catch {
    datalist.innerHTML = "";
  }
}

function showFormError(error: unknown): void {
  const el: HTMLElement | null = byId("formError");
  if (el) {
    el.textContent = errorMessage(error, "Erreur lors de la création de la piste.");
    el.style.display = "block";
  }
}

async function submitTrack(): Promise<void> {
  const submitBtn: HTMLButtonElement | null = byId<HTMLButtonElement>("submitBtn");
  if (submitBtn) submitBtn.disabled = true;

  const formData: FormData = new FormData();
  formData.append("title", inputValue("fTitle"));
  formData.append("artist_name", inputValue("fArtistName"));
  formData.append("access_type", byId<HTMLSelectElement>("fAccessType")?.value ?? "free");
  formData.append("duration", inputValue("fDuration") || "0");
  formData.append(
    "is_trending",
    byId<HTMLInputElement>("fIsTrending")?.checked ? "on" : "off",
  );

  const audio: File | undefined = byId<HTMLInputElement>("fAudio")?.files?.[0];
  if (audio) formData.append("audio", audio);
  const cover: File | undefined = byId<HTMLInputElement>("fCover")?.files?.[0];
  if (cover) formData.append("cover", cover);

  try {
    const resp: Response = await fetch(apiUrl("/api/music/tracks"), {
      method: "POST",
      headers: { "X-CSRFToken": getCsrfToken() },
      body: formData,
      credentials: "include",
    });
    const data: { status?: string; message?: string } = (await resp.json()) as {
      status?: string;
      message?: string;
    };
    if (!resp.ok || data.status !== "success") {
      throw new Error(data.message ?? "Erreur lors de la création de la piste.");
    }
    window.location.href = "/admin/music";
  } catch (error) {
    showFormError(error);
    if (submitBtn) submitBtn.disabled = false;
  }
}

const admin = await loadAdminShell();
setTextById("adminErrorMessage", "Impossible de charger les données.");
if (admin) {
  setVisibleById("adminLoading", false);
  setVisibleById("adminContent", true);
  void loadArtistSuggestions();

  byId<HTMLFormElement>("addTrackForm")?.addEventListener("submit", (e: SubmitEvent) => {
    e.preventDefault();
    void submitTrack();
  });
}

byId("adminRetryBtn")?.addEventListener("click", () => {
  window.location.reload();
});

// Type local utilisé uniquement pour la clarté des suggestions.
export type { Artist };
