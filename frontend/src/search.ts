/**
 * Recherche : suggestions en direct dans la barre de navigation,
 * et filtres (type / tri) de la page catalogue films.
 */

import { api } from "./api";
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
    if (dropdown && e.target instanceof Element && !e.target.closest(".nav-search")) {
      dropdown.style.display = "none";
    }
  });

  input.addEventListener("keypress", (e: KeyboardEvent) => {
    if (e.key === "Enter") {
      const q: string = input.value.trim();
      if (q) spaNavigate(`/movies?search=${encodeURIComponent(q)}`);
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

    dropdown.innerHTML = data.data
      .map(
        (item: SearchSuggestion) => `
      <a href="${safeUrl(item.url)}" style="display:flex;align-items:center;gap:var(--space-12);padding:var(--space-10) var(--space-16);border-bottom:var(--border-width) solid var(--border);transition:var(--transition);">
        <img src="${safeUrl(item.image)}" style="width:40px;height:40px;border-radius:var(--radius-6);object-fit:cover;background:var(--bg-elevated);">
        <div style="flex:1;min-width:0;">
          <div style="font-weight:600;font-size:var(--font-size-md);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escapeHtml(item.title)}</div>
          <div style="font-size:var(--font-size-2xs);color:var(--text-muted);">${escapeHtml(item.subtitle)}</div>
        </div>
        <span class="badge badge-${item.type === "movie" ? "hd" : "premium"}" style="font-size:var(--font-size-2xs);">${escapeHtml(item.type)}</span>
      </a>
    `,
      )
      .join("");

    // Survol et image en erreur : écouteurs (remplacent onmouseover/onmouseout/onerror)
    dropdown.querySelectorAll("a").forEach((anchor: HTMLAnchorElement) => {
      anchor.addEventListener("mouseover", () => {
        anchor.style.background = "rgba(124,92,252,0.06)";
      });
      anchor.addEventListener("mouseout", () => {
        anchor.style.background = "transparent";
      });
      const img: HTMLImageElement | null = anchor.querySelector("img");
      img?.addEventListener("error", () => {
        img.style.display = "none";
      });
    });

    Object.assign(dropdown.style, {
      display: "block",
      position: "absolute",
      top: "100%",
      left: "0",
      right: "0",
      background: "var(--bg-card)",
      border: "1px solid var(--border)",
      borderRadius: "var(--radius)",
      maxHeight: "400px",
      overflowY: "auto",
      zIndex: "2000",
      boxShadow: "var(--shadow)",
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
