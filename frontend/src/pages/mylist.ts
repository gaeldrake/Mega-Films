/**
 * Page « Ma liste » (`/my-list`) : films et musiques ajoutés par
 * l'utilisateur connecté (`GET /api/users/watchlist`). Le retrait se
 * fait via le bouton bascule des cartes (même endpoint que l'accueil) ;
 * la carte retirée disparaît de la grille. Sans connexion : invitation
 * à se connecter, aucune donnée inventée.
 */

import { api, errorMessage } from "../api";
import { byId } from "../dom";
import { playTrack, trackCard } from "../music";
import { bindMovieCards, movieCard } from "../recommendations";
import { showToast } from "../ui";
import type { PageContext } from "../router";
import type {
  Movie,
  Track,
  WatchlistListItem,
  WatchlistListResponse,
  WatchlistToggleResponse,
} from "../types/api";

const HTML = `<section class="catalog-page">
    <div class="container">
        <div class="section-header" style="text-align:left;">
            <h2><i class="fas fa-bookmark" style="color:var(--primary)"></i> Ma liste</h2>
            <p id="mylistCount"></p>
        </div>

        <div style="text-align:center;padding:var(--space-80) var(--space-20);" id="mylistLoading">
            <div class="loading-spinner"></div>
            <p style="color:var(--text-muted);margin-top:var(--space-16);">Chargement de votre liste…</p>
        </div>

        <div id="mylistAnon" style="display:none;text-align:center;padding:var(--space-64) var(--space-20);">
            <p style="font-size:var(--font-size-lg);margin-bottom:var(--space-24);">Connectez-vous pour retrouver vos films et musiques enregistrés.</p>
            <a href="/auth/login" class="btn btn-primary"><i class="fas fa-sign-in-alt"></i> Se connecter</a>
        </div>

        <div id="mylistError" style="display:none;text-align:center;padding:var(--space-64) var(--space-20);">
            <p id="mylistErrorMessage" style="color:var(--text-muted);margin-bottom:var(--space-24);">Impossible de charger votre liste.</p>
            <a href="/movies" class="btn btn-outline">Découvrir des films</a>
        </div>

        <div id="mylistEmpty" style="display:none;text-align:center;padding:var(--space-64) var(--space-20);">
            <p style="font-size:var(--font-size-lg);margin-bottom:var(--space-24);">Votre liste est vide pour le moment.</p>
            <a href="/movies" class="btn btn-primary"><i class="fas fa-film"></i> Découvrir des films</a>
        </div>

        <div class="catalog-grid" id="mylistGrid"></div>

        <h3 id="mylistTracksTitle" style="display:none;margin:var(--space-40) 0 var(--space-16);">Musiques</h3>
        <div id="mylistTracksGrid" style="display:flex;flex-wrap:wrap;gap:var(--space-16);"></div>
    </div>
</section>`;

function showBlock(id: string): void {
  for (const blockId of ["mylistLoading", "mylistAnon", "mylistError", "mylistEmpty"]) {
    const el: HTMLElement | null = byId(blockId);
    if (el) el.style.display = blockId === id ? "" : "none";
  }
}

/** Compte affiché + état vide selon ce qui reste réellement dans les grilles. */
function refreshMeta(): void {
  const movies: number = document.querySelectorAll("#mylistGrid .movie-card").length;
  const tracks: number = document.querySelectorAll("#mylistTracksGrid .music-card").length;
  const count: HTMLElement | null = byId("mylistCount");
  if (count) {
    const parts: string[] = [];
    if (movies) parts.push(`${movies} film${movies > 1 ? "s" : ""}`);
    if (tracks) parts.push(`${tracks} musique${tracks > 1 ? "s" : ""}`);
    count.textContent = parts.join(" • ");
  }
  const empty: HTMLElement | null = byId("mylistEmpty");
  if (empty && movies + tracks === 0) {
    showBlock("mylistEmpty");
  }
}

async function toggleWatchlistButton(btn: HTMLElement): Promise<void> {
  const id: string | undefined = btn.dataset.watchlistToggle;
  if (!id) return;
  try {
    const response: WatchlistToggleResponse = await api.post<WatchlistToggleResponse>(
      `/api/movies/${encodeURIComponent(id)}/watchlist`,
      {},
    );
    if (response.in_watchlist === true) return;
    const card: HTMLElement | null = btn.closest<HTMLElement>(".movie-card");
    card?.remove();
    showToast("Retiré de Ma liste", "success");
    refreshMeta();
  } catch {
    showToast("Impossible de mettre à jour Ma liste", "error");
  }
}

async function quickLikeButton(btn: HTMLElement): Promise<void> {
  const id: string | undefined = btn.dataset.likeMovie;
  if (!id) return;
  if (btn.classList.contains("is-liked")) {
    showToast("Merci ! Avis déjà enregistré.", "info");
    return;
  }
  try {
    await api.post(`/api/movies/${encodeURIComponent(id)}/reviews`, { rating: 10, comment: "" });
    btn.classList.add("is-liked");
    showToast("Avis enregistré !", "success");
  } catch {
    showToast("Impossible d'enregistrer l'avis", "error");
  }
}

/** Délégation capture : les clics d'action ne doivent pas ouvrir la carte. */
function initDelegation(signal: AbortSignal): void {
  document.addEventListener(
    "click",
    (e: MouseEvent) => {
      const t: HTMLElement | null = e.target as HTMLElement | null;
      if (!t || !t.closest("#mylistGrid")) return;
      const wlBtn: HTMLElement | null = t.closest<HTMLElement>("[data-watchlist-toggle]");
      if (wlBtn) {
        e.preventDefault();
        e.stopPropagation();
        void toggleWatchlistButton(wlBtn);
        return;
      }
      const likeBtn: HTMLElement | null = t.closest<HTMLElement>("[data-like-movie]");
      if (likeBtn) {
        e.preventDefault();
        e.stopPropagation();
        void quickLikeButton(likeBtn);
      }
    },
    { capture: true, signal },
  );
}

function renderList(items: WatchlistListItem[]): void {
  const movies: Movie[] = [];
  const tracks: Track[] = [];
  for (const item of items) {
    if (item.type === "movie") movies.push(item.item as Movie);
    else if (item.type === "track") tracks.push(item.item as Track);
  }

  const grid: HTMLElement | null = byId("mylistGrid");
  if (grid) {
    grid.innerHTML = movies
      .map((m: Movie) => movieCard(m, { loggedIn: true, inWatchlist: true }))
      .join("");
    bindMovieCards(grid);
  }

  const tracksGrid: HTMLElement | null = byId("mylistTracksGrid");
  const tracksTitle: HTMLElement | null = byId("mylistTracksTitle");
  if (tracksGrid) {
    tracksGrid.innerHTML = tracks.map(trackCard).join("");
    if (tracksTitle) tracksTitle.style.display = tracks.length ? "" : "none";
    tracksGrid.querySelectorAll<HTMLElement>(".music-card").forEach((card: HTMLElement) => {
      card.addEventListener("click", () => {
        void playTrack({
          id: card.dataset.trackId,
          title: card.dataset.title,
          artist: card.dataset.artist,
          cover: card.dataset.cover,
        });
      });
    });
  }

  if (movies.length + tracks.length === 0) {
    showBlock("mylistEmpty");
  } else {
    showBlock("");
  }
  refreshMeta();
}

export async function mount(ctx: PageContext): Promise<void> {
  document.title = "Ma liste — Mega Films";
  ctx.root.innerHTML = HTML;

  if (!ctx.user) {
    showBlock("mylistAnon");
    return;
  }

  initDelegation(ctx.signal);
  try {
    const response: WatchlistListResponse = await api.get<WatchlistListResponse>(
      "/api/users/watchlist",
      ctx.signal,
    );
    if (ctx.signal.aborted) return;
    renderList(response.data);
  } catch (error) {
    if (ctx.signal.aborted) return;
    const message: HTMLElement | null = byId("mylistErrorMessage");
    if (message) {
      message.textContent = errorMessage(error, "Impossible de charger votre liste.");
    }
    showBlock("mylistError");
  }
}
