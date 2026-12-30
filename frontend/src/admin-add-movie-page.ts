/**
 * Admin — Ajouter un film/série (`/admin/movies/add`) : genres via
 * `GET /api/movies/genres`, création via `POST /api/movies`
 * (multipart, mêmes noms de champs que le formulaire Flask), aperçu
 * de l'affiche, puis redirection vers la liste admin.
 */

import { initAdminPage } from "./admin";
import { apiUrl, api, errorMessage, getCsrfToken } from "./api";
import { byId, escapeHtml } from "./dom";
import { spaNavigate, spaReload } from "./nav";
import type { PageContext } from "./router";

let activeSignal: AbortSignal | undefined;
import { guardAdminUser, setTextById, setVisibleById } from "./shell";
import type { Genre, GenresResponse } from "./types/api";

function inputValue(id: string): string {
  return byId<HTMLInputElement>(id)?.value ?? byId<HTMLTextAreaElement>(id)?.value ?? "";
}

function selectValue(id: string): string {
  return byId<HTMLSelectElement>(id)?.value ?? "";
}

function isChecked(id: string): boolean {
  return byId<HTMLInputElement>(id)?.checked ?? false;
}

function renderGenres(genres: Genre[]): void {
  const container: HTMLElement | null = byId("genresContainer");
  if (!container) return;
  container.innerHTML =
    genres.length > 0
      ? genres
          .map(
            (genre: Genre) => `
            <label class="genre-pill" style="display:flex;align-items:center;gap:var(--space-7);background:var(--bg-elevated);border:var(--border-width) solid var(--border);border-radius:var(--radius-pill);padding:var(--space-6) var(--space-14);cursor:pointer;transition:var(--transition);">
              <input type="checkbox" name="genres" value="${genre.id}" style="accent-color:var(--primary);cursor:pointer;">
              <span style="font-size:var(--font-size-sm);">${escapeHtml(genre.name)}</span>
            </label>`,
          )
          .join("")
      : '<p style="color:var(--text-muted);font-size:var(--font-size-sm);">Aucun genre disponible.</p>';
}

function bindPosterPreview(): void {
  const input: HTMLInputElement | null = byId<HTMLInputElement>("fPoster");
  const preview: HTMLElement | null = byId("posterPreview");
  if (!input || !preview) return;
  input.addEventListener("change", () => {
    const file: File | undefined = input.files?.[0];
    if (!file) return;
    const reader: FileReader = new FileReader();
    reader.onload = () => {
      preview.innerHTML = `<img src="${String(reader.result)}" style="width:100%;height:100%;object-fit:cover;" alt="Aperçu affiche">`;
    };
    reader.readAsDataURL(file);
  });
}

function showFormError(error: unknown): void {
  const el: HTMLElement | null = byId("formError");
  if (el) {
    el.textContent = errorMessage(error, "Erreur lors de la création du film.");
    el.style.display = "block";
  }
}

async function submitMovie(form: HTMLFormElement): Promise<void> {
  const submitBtn: HTMLButtonElement | null = byId<HTMLButtonElement>("submitBtn");
  if (submitBtn) submitBtn.disabled = true;

  const formData: FormData = new FormData();
  formData.append("title", inputValue("fTitle"));
  formData.append("content_type", selectValue("fContentType"));
  formData.append("access_type", selectValue("fAccessType"));
  formData.append("description", inputValue("fDescription"));
  formData.append("year", inputValue("fYear") || "2024");
  formData.append("duration", inputValue("fDuration") || "0");
  formData.append("quality", selectValue("fQuality"));
  formData.append("director", inputValue("fDirector"));
  formData.append("is_published", isChecked("fIsPublished") ? "on" : "off");
  formData.append("is_featured", isChecked("fIsFeatured") ? "on" : "off");
  formData.append("is_trending", isChecked("fIsTrending") ? "on" : "off");

  form.querySelectorAll<HTMLInputElement>('input[name="genres"]:checked').forEach((cb: HTMLInputElement) => {
    formData.append("genres", cb.value);
  });

  const poster: File | undefined = byId<HTMLInputElement>("fPoster")?.files?.[0];
  if (poster) formData.append("poster", poster);

  try {
    const resp: Response = await fetch(apiUrl("/api/movies/"), {
      method: "POST",
      headers: { "X-CSRFToken": getCsrfToken() },
      body: formData,
      credentials: "include",
      signal: activeSignal,
    });
    const data: { status?: string; message?: string } = (await resp.json()) as {
      status?: string;
      message?: string;
    };
    if (!resp.ok || data.status !== "success") {
      throw new Error(data.message ?? "Erreur lors de la création du film.");
    }
    spaNavigate("/admin/movies");
  } catch (error) {
    showFormError(error);
    if (submitBtn) submitBtn.disabled = false;
  }
}

export async function mountPage(ctx: PageContext): Promise<(() => void) | void> {
  activeSignal = ctx.signal;
  const admin = ctx.user;
  if (!guardAdminUser(admin)) return;
  const cleanupAdmin: () => void = initAdminPage(ctx.signal);
  byId("adminRetryBtn")?.addEventListener("click", () => {
    spaReload();
  });
  setTextById("adminErrorMessage", "Impossible de charger les données.");
  if (admin) {
    try {
      const response: GenresResponse = await api.get<GenresResponse>("/api/movies/genres", activeSignal);
      renderGenres(response.data);
    } catch {
      renderGenres([]);
    }
    bindPosterPreview();
  
    byId<HTMLFormElement>("addMovieForm")?.addEventListener("submit", (e: SubmitEvent) => {
      e.preventDefault();
      void submitMovie(e.currentTarget as HTMLFormElement);
    });
  
    setVisibleById("adminLoading", false);
    setVisibleById("adminContent", true);
  }
  return cleanupAdmin;
}
