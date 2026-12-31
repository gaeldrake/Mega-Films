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
import type {
  Genre,
  GenresResponse,
  TmdbImportResponse,
  TmdbPreviewData,
  TmdbPreviewResponse,
  TmdbSearchResponse,
  TmdbStatusResponse,
} from "./types/api";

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


// ------------------------------------------------------------ panneau TMDB

let tmdbSelection: { tmdb_id: number; media_type: string } | null = null;

const TMDB_ATTRIBUTION_FALLBACK =
  "This product uses the TMDB API but is not endorsed or certified by TMDB.";

function tmdbFormatValue(value: unknown): string {
  if (value === null || value === undefined || value === "") return "—";
  if (Array.isArray(value)) {
    return value.length > 0 ? value.map(String).join(", ") : "—";
  }
  const text = String(value);
  return text.length > 80 ? `${text.slice(0, 80)}…` : text;
}

function tmdbIsEmpty(value: unknown): boolean {
  return (
    value === null ||
    value === undefined ||
    value === "" ||
    (Array.isArray(value) && value.length === 0)
  );
}

function tmdbSetAttribution(text?: string): void {
  const el: HTMLElement | null = byId("tmdbAttribution");
  if (el) el.textContent = text ?? TMDB_ATTRIBUTION_FALLBACK;
}

function tmdbShowStatus(message: string, isError = false): void {
  const el: HTMLElement | null = byId("tmdbStatus");
  if (!el) return;
  el.textContent = message;
  el.style.color = isError ? "var(--danger)" : "var(--text-muted)";
}

function tmdbSetEnabled(enabled: boolean): void {
  const btn: HTMLButtonElement | null = byId<HTMLButtonElement>("tmdbSearchBtn");
  if (btn) btn.disabled = !enabled;
  const input: HTMLInputElement | null = byId<HTMLInputElement>("tmdbQuery");
  if (input) input.disabled = !enabled;
}

async function loadTmdbStatus(): Promise<void> {
  tmdbSetAttribution();
  try {
    const response: TmdbStatusResponse = await api.get<TmdbStatusResponse>(
      "/api/admin/tmdb/status",
      activeSignal,
    );
    tmdbSetAttribution(response.attribution?.text);
    if (response.data.enabled) {
      tmdbShowStatus(
        "TMDB configurée : recherchez un contenu, vérifiez l'aperçu, puis importez les champs cochés.",
      );
      tmdbSetEnabled(true);
    } else {
      tmdbShowStatus(
        "TMDB non configurée (TMDB_ACCESS_TOKEN ou TMDB_API_KEY dans backend/.env) : l'import externe est désactivé, le formulaire ci-dessous fonctionne normalement.",
        true,
      );
      tmdbSetEnabled(false);
    }
  } catch {
    tmdbShowStatus(
      "État TMDB indisponible pour le moment : le formulaire ci-dessous reste utilisable.",
      true,
    );
    tmdbSetEnabled(false);
  }
}

async function searchTmdb(): Promise<void> {
  const resultsEl: HTMLElement | null = byId("tmdbResults");
  if (!resultsEl) return;
  const query = inputValue("tmdbQuery").trim();
  if (!query) {
    resultsEl.innerHTML = "";
    return;
  }
  const mediaType = selectValue("tmdbType") || "movie";
  resultsEl.innerHTML =
    '<p style="color:var(--text-muted);">Recherche TMDB…</p>';
  try {
    const response: TmdbSearchResponse = await api.get<TmdbSearchResponse>(
      `/api/admin/tmdb/search?q=${encodeURIComponent(query)}&type=${encodeURIComponent(mediaType)}`,
      activeSignal,
    );
    const results = response.data.results;
    if (results.length === 0) {
      resultsEl.innerHTML =
        '<p style="color:var(--text-muted);">Aucun résultat TMDB.</p>';
      return;
    }
    resultsEl.innerHTML = results
      .map(
        (item) => `
      <div style="display:flex;gap:12px;align-items:center;padding:8px 0;border-bottom:1px solid var(--border);">
        ${item.poster_url ? `<img src="${escapeHtml(item.poster_url)}" alt="" style="width:36px;height:54px;object-fit:cover;border-radius:4px;">` : ""}
        <div style="flex:1;min-width:0;">
          <strong>${escapeHtml(item.title)}${item.year ? ` (${item.year})` : ""}</strong>
          <p style="color:var(--text-muted);font-size:var(--font-size-sm);margin:2px 0 0;">${escapeHtml(item.overview)}</p>
        </div>
        <button type="button" class="btn btn-outline btn-sm" data-tmdb-id="${item.tmdb_id}" data-tmdb-type="${escapeHtml(item.media_type)}">Aperçu</button>
      </div>`,
      )
      .join("");
  } catch (error) {
    resultsEl.innerHTML = `<p style="color:var(--danger);">${escapeHtml(errorMessage(error, "Recherche TMDB impossible."))}</p>`;
  }
}

function renderTmdbPreview(preview: TmdbPreviewData): void {
  const el: HTMLElement | null = byId("tmdbPreview");
  if (!el) return;
  tmdbSelection = { tmdb_id: preview.tmdb_id, media_type: preview.media_type };
  const existing = preview.existing_movie;
  const rows = preview.fields
    .map((field) => {
      const incomingHtml =
        (field.field === "poster" || field.field === "backdrop") &&
        typeof field.incoming === "string" &&
        field.incoming.startsWith("http")
          ? `<img src="${escapeHtml(field.incoming)}" alt="" style="height:48px;border-radius:6px;">`
          : escapeHtml(tmdbFormatValue(field.incoming));
      const disabled = field.state === "same" || tmdbIsEmpty(field.incoming);
      return `<tr>
      <td style="padding:6px 8px;"><label><input type="checkbox" name="tmdbField" value="${escapeHtml(field.field)}" ${field.default_apply ? "checked" : ""} ${disabled ? "disabled" : ""} style="accent-color:var(--primary);"> ${escapeHtml(field.label)}</label></td>
      <td style="padding:6px 8px;color:var(--text-muted);">${escapeHtml(tmdbFormatValue(field.current))}</td>
      <td style="padding:6px 8px;">${incomingHtml}</td>
    </tr>`;
    })
    .join("");
  el.innerHTML = `
    <h4 style="margin-bottom:8px;">Aperçu TMDB${preview.imdb_id ? ` — ${escapeHtml(preview.imdb_id)}` : ""}</h4>
    <p style="color:var(--text-muted);font-size:var(--font-size-sm);margin-bottom:8px;">${existing ? `Fiche locale liée : <strong>#${existing.id} ${escapeHtml(existing.title)}</strong> — les champs déjà remplis ne sont remplacés que si vous les cochez.` : "Aucune fiche locale liée : l'import créera une nouvelle fiche en brouillon (non publiée par défaut)."}</p>
    <div style="overflow-x:auto;">
      <table style="width:100%;border-collapse:collapse;font-size:var(--font-size-sm);">
        <thead><tr><th style="text-align:left;padding:6px 8px;">Champ</th><th style="text-align:left;padding:6px 8px;">Actuel (local)</th><th style="text-align:left;padding:6px 8px;">TMDB</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>
    </div>
    <div style="display:flex;gap:12px;align-items:center;flex-wrap:wrap;margin-top:12px;">
      <label style="font-size:var(--font-size-sm);">Accès
        <select id="tmdbAccessType" class="admin-select" style="margin-left:6px;">
          <option value="free">Gratuit</option>
          <option value="premium">Premium</option>
        </select>
      </label>
      <label style="font-size:var(--font-size-sm);"><input type="checkbox" id="tmdbPublish" style="accent-color:var(--primary);"> Publier immédiatement</label>
      <button type="button" class="btn btn-primary" id="tmdbImportBtn">Importer les champs cochés</button>
    </div>
    <p id="tmdbImportMsg" style="margin-top:10px;"></p>`;
}

async function loadTmdbPreview(tmdbId: number, mediaType: string): Promise<void> {
  const el: HTMLElement | null = byId("tmdbPreview");
  if (!el) return;
  el.innerHTML =
    '<p style="color:var(--text-muted);">Chargement de l\'aperçu TMDB…</p>';
  try {
    const response: TmdbPreviewResponse = await api.get<TmdbPreviewResponse>(
      `/api/admin/tmdb/preview/${tmdbId}?type=${encodeURIComponent(mediaType)}`,
      activeSignal,
    );
    renderTmdbPreview(response.data);
  } catch (error) {
    el.innerHTML = `<p style="color:var(--danger);">${escapeHtml(errorMessage(error, "Aperçu TMDB impossible."))}</p>`;
  }
}

async function submitTmdbImport(): Promise<void> {
  const msg: HTMLElement | null = byId("tmdbImportMsg");
  if (!msg || !tmdbSelection) return;
  const fields: string[] = [];
  document
    .querySelectorAll<HTMLInputElement>(
      '#tmdbPreview input[name="tmdbField"]:checked',
    )
    .forEach((cb) => fields.push(cb.value));
  msg.style.color = "var(--text-muted)";
  msg.textContent = "Import TMDB en cours…";
  const btn: HTMLButtonElement | null = byId<HTMLButtonElement>("tmdbImportBtn");
  if (btn) btn.disabled = true;
  try {
    const response: TmdbImportResponse = await api.post<TmdbImportResponse>(
      "/api/admin/tmdb/import",
      {
        tmdb_id: tmdbSelection.tmdb_id,
        media_type: tmdbSelection.media_type,
        overwrite_fields: fields,
        access_type: selectValue("tmdbAccessType") || "free",
        is_published: isChecked("tmdbPublish"),
      },
      activeSignal,
    );
    const data = response.data;
    msg.style.color = "var(--success)";
    msg.innerHTML = `${data.created ? "Fiche créée" : "Fiche mise à jour"} : <strong>${escapeHtml(data.movie.title)}</strong> — champs importés : ${escapeHtml(data.applied_fields.join(", ") || "aucun")}. <a href="/admin/movies">Voir la liste des films</a>`;
  } catch (error) {
    msg.style.color = "var(--danger)";
    msg.textContent = errorMessage(error, "Import TMDB impossible.");
    if (btn) btn.disabled = false;
  }
}

function bindTmdbPanel(): void {
  tmdbSetAttribution();
  void loadTmdbStatus();
  byId("tmdbSearchBtn")?.addEventListener("click", () => {
    void searchTmdb();
  });
  byId<HTMLInputElement>("tmdbQuery")?.addEventListener(
    "keydown",
    (e: KeyboardEvent) => {
      if (e.key === "Enter") {
        e.preventDefault();
        void searchTmdb();
      }
    },
  );
  byId("tmdbResults")?.addEventListener("click", (e: Event) => {
    const btn = (e.target as HTMLElement).closest<HTMLButtonElement>(
      "button[data-tmdb-id]",
    );
    if (!btn) return;
    void loadTmdbPreview(Number(btn.dataset.tmdbId), btn.dataset.tmdbType ?? "movie");
  });
  byId("tmdbPreview")?.addEventListener("click", (e: Event) => {
    if ((e.target as HTMLElement).closest("#tmdbImportBtn")) {
      void submitTmdbImport();
    }
  });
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
    bindTmdbPanel();
  
    byId<HTMLFormElement>("addMovieForm")?.addEventListener("submit", (e: SubmitEvent) => {
      e.preventDefault();
      void submitMovie(e.currentTarget as HTMLFormElement);
    });
  
    setVisibleById("adminLoading", false);
    setVisibleById("adminContent", true);
  }
  return cleanupAdmin;
}
