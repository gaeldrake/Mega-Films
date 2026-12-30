/**
 * Recherche : suggestions en direct dans la barre de navigation,
 * et filtres (type / tri) de la page catalogue films.
 */

import { API_BASE, api } from "./api";
import { byId, escapeHtml, safeUrl } from "./dom";
import { spaNavigate } from "./nav";
import type { SearchSuggestion, SearchSuggestionsResponse } from "./types/api";

export function initSearch(): void {
  const input: HTMLInputElement | null = byId<HTMLInputElement>("searchInput");
  const dropdown: HTMLElement | null = byId("searchDropdown");
  if (!input) return;

  let debounceTimer: ReturnType<typeof setTimeout> | undefined;

  input.addEventListener("input", () => {
    if (debounceTimer !== undefined) clearTimeout(debounceTimer);
    const query: string = input.value.trim();
    if (query.length < 2) {
      if (dropdown) dropdown.style.display = "none";
      return;
    }
    debounceTimer = setTimeout(() => {
      void fetchSuggestions(query, dropdown);
    }, 300);
  });

  document.addEventListener("click", (e: MouseEvent) => {
    if (dropdown && e.target instanceof Element && !e.target.closest(".nav-right")) {
      dropdown.style.display = "none";
    }
  });

  input.addEventListener("keypress", (e: KeyboardEvent) => {
    if (e.key === "Enter") {
      const q: string = input.value.trim();
      if (q) spaNavigate(`/movies?search=${encodeURIComponent(q)}`);
    }
  });

  input.addEventListener("keydown", (e: KeyboardEvent) => {
    if (e.key === "Escape") {
      if (dropdown) dropdown.style.display = "none";
      input.blur();
    }
  });
}

async function fetchSuggestions(query: string, dropdown: HTMLElement | null): Promise<void> {
  try {
    const data: SearchSuggestionsResponse = await api.get<SearchSuggestionsResponse>(
      `/api/search/suggestions?q=${encodeURIComponent(query)}`,
    );
    if (!dropdown || !data.data.length) {
      if (dropdown) dropdown.style.display = "none";
      return;
    }

    const items: SearchSuggestion[] = data.data;
    const movies: SearchSuggestion[] = items.filter((i: SearchSuggestion) => i.type === "movie");
    const tracks: SearchSuggestion[] = items.filter((i: SearchSuggestion) => i.type === "track");

    const posterSrc = (item: SearchSuggestion, slug: string): string => {
      const raw: string = (item.image ?? "").trim();
      if (raw) return safeUrl(raw.startsWith("uploads/") ? `${API_BASE}/static/${raw}` : raw);
      return safeUrl(`https://picsum.photos/seed/${encodeURIComponent(slug)}/300/450`);
    };

    const movieCards: string = movies
      .map((item: SearchSuggestion) => {
        const slug: string = item.url.replace(/^\/movie\//, "");
        return `<a class="search-card" href="/title/${escapeHtml(slug)}">
          <img src="${posterSrc(item, slug)}" alt="" loading="lazy">
          <span class="search-card-title">${escapeHtml(item.title)}</span>
          <span class="search-card-sub">${escapeHtml(item.subtitle)}</span>
        </a>`;
      })
      .join("");

    const trackRows: string = tracks
      .map(
        (item: SearchSuggestion) => `
      <a class="search-track-row" href="${safeUrl(item.url)}">
        <img src="${posterSrc(item, item.title)}" alt="" loading="lazy">
        <span class="search-track-info">
          <span class="search-track-title">${escapeHtml(item.title)}</span>
          <span class="search-track-sub">${escapeHtml(item.subtitle)}</span>
        </span>
        <i class="fas fa-music search-track-icon"></i>
      </a>`,
      )
      .join("");

    dropdown.innerHTML = `
      ${movies.length ? `<div class="search-section-title">Films &amp; Séries</div><div class="search-grid">${movieCards}</div>` : ""}
      ${tracks.length ? `<div class="search-section-title">Musiques</div>${trackRows}` : ""}
      <a class="search-view-all" href="/movies?search=${encodeURIComponent(query)}"><span>Voir tous les résultats</span><i class="fas fa-arrow-right"></i></a>`;

    // Le positionnement (grille, largeur) vit dans styles.css.
    dropdown.style.display = "block";

    dropdown.querySelectorAll<HTMLImageElement>("img").forEach((img: HTMLImageElement) => {
      img.addEventListener("error", () => {
        img.style.opacity = "0";
      });
    });
  } catch {
    /* ignore */
  }
}

// ---------------------------------------------------------------- page /movies

function applyTypeFilter(type: string): void {
  const params: URLSearchParams = new URLSearchParams(window.location.search);
  if (type) params.set("type", type);
  else params.delete("type");
  params.delete("page");
  spaNavigate(`/movies?${params.toString()}`);
}

function applySortFilter(sort: string): void {
  const params: URLSearchParams = new URLSearchParams(window.location.search);
  params.set("sort", sort);
  params.delete("page");
  spaNavigate(`/movies?${params.toString()}`);
}

export function initMoviesFilters(): void {
  const typeFilter: HTMLSelectElement | null = byId<HTMLSelectElement>("typeFilter");
  typeFilter?.addEventListener("change", () => applyTypeFilter(typeFilter.value));

  const sortFilter: HTMLSelectElement | null = byId<HTMLSelectElement>("sortFilter");
  sortFilter?.addEventListener("change", () => applySortFilter(sortFilter.value));
}
