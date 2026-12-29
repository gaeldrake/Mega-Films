/**
 * Page de lecture d'un film/série : watchlist, téléchargement, partage,
 * mention J'aime, notation par étoiles, envoi d'avis, suivi de la
 * progression de lecture et sélecteur de qualité.
 */

import { apiUrl, api, errorMessage, getCsrfToken } from "./api";
import { byId, getAppConfig } from "./dom";
import { spaReload } from "./nav";
import { showPremiumModal, showToast } from "./ui";
import type { ReviewPostResponse, WatchlistToggleResponse } from "./types/api";

let selectedRating: number = 0;

async function toggleWatchlist(movieId: string, btn: HTMLElement | null): Promise<void> {
  if (!getAppConfig().isAuthenticated) {
    showToast("Connectez-vous pour ajouter à votre liste", "warning");
    return;
  }

  try {
    const data: WatchlistToggleResponse = await api.post<WatchlistToggleResponse>(
      `/api/movies/${movieId}/watchlist`,
    );
    showToast(data.message, "success");
    if (btn) {
      btn.innerHTML = data.in_watchlist
        ? '<i class="fas fa-check"></i> Dans la liste'
        : '<i class="fas fa-plus"></i> Ma Liste';
    }
  } catch (error) {
    showToast(errorMessage(error, "Erreur serveur"), "error");
  }
}

async function submitReview(movieId: string, rating: number, comment: string): Promise<void> {
  try {
    await api.post<ReviewPostResponse>(`/api/movies/${movieId}/reviews`, { rating, comment });
    showToast("Avis enregistré !", "success");
    spaReload();
  } catch (error) {
    showToast(errorMessage(error, "Erreur serveur"), "error");
  }
}

function selectRating(value: number): void {
  selectedRating = value;
  const hidden: HTMLInputElement | null = byId<HTMLInputElement>("reviewRating");
  if (hidden) hidden.value = String(value);
  document.querySelectorAll<HTMLElement>(".rating-star").forEach((btn: HTMLElement) => {
    const r: number = Number.parseInt(btn.dataset.rating ?? "0", 10);
    if (r <= value) {
      btn.style.background = "var(--warning)";
      btn.style.color = "#000";
      btn.style.borderColor = "var(--warning)";
    } else {
      btn.style.background = "var(--bg-elevated)";
      btn.style.color = "var(--text-muted)";
      btn.style.borderColor = "var(--border)";
    }
  });
}

function handleReviewSubmit(e: SubmitEvent): void {
  e.preventDefault();
  const form: HTMLFormElement = e.currentTarget as HTMLFormElement;
  const ratingInput: HTMLInputElement | null = byId<HTMLInputElement>("reviewRating");
  const commentInput: HTMLTextAreaElement | null = byId<HTMLTextAreaElement>("reviewComment");
  const rating: string = ratingInput?.value ?? "";
  const comment: string = commentInput?.value ?? "";
  if (!rating) {
    showToast("Sélectionnez une note", "warning");
    return;
  }
  void submitReview(form.dataset.movieId ?? "", Number.parseFloat(rating), comment);
}

function shareMovie(btn: HTMLElement): void {
  const url: string = window.location.href;
  const title: string = btn.dataset.movieTitle ?? "";
  if (navigator.share) {
    void navigator.share({ title, url });
  } else {
    void navigator.clipboard.writeText(url).then(() => showToast("🔗 Lien copié !", "success"));
  }
}

function likeMovie(btn: HTMLElement): void {
  btn.style.borderColor = "var(--accent)";
  btn.style.color = "var(--accent)";
  showToast("👍 Merci pour votre like !", "success");
}

function downloadMovie(): void {
  showToast("📥 Téléchargement lancé...", "success");
}

export function initVideoQualitySelector(): void {
  const container: HTMLElement | null = byId("qualitySelector");
  if (!container) return;

  container.querySelectorAll<HTMLElement>(".quality-btn").forEach((btn: HTMLElement) => {
    btn.addEventListener("click", () => {
      container.querySelectorAll(".quality-btn").forEach((b: Element) => b.classList.remove("active"));
      btn.classList.add("active");
      const quality: string | undefined = btn.dataset.quality;
      showToast(`Qualité ${quality} sélectionnée`, "info");
    });
  });
}

/**
 * Liaisons propres à la page /movie/<slug> (script inline historique +
 * actions globales de app.js).
 */
export function initPlayerPage(signal?: AbortSignal): void {
  const watchlistBtn: HTMLButtonElement | null = byId<HTMLButtonElement>("watchlistBtn");
  watchlistBtn?.addEventListener("click", () => {
    void toggleWatchlist(watchlistBtn.dataset.movieId ?? "", watchlistBtn);
  });

  const downloadBtn: HTMLButtonElement | null = byId<HTMLButtonElement>("downloadMovieBtn");
  downloadBtn?.addEventListener("click", () => {
    if (downloadBtn.dataset.premiumDownload === "true") {
      downloadMovie();
    } else {
      showPremiumModal("téléchargement");
    }
  });

  const shareBtn: HTMLButtonElement | null = byId<HTMLButtonElement>("shareMovieBtn");
  shareBtn?.addEventListener("click", () => shareMovie(shareBtn));

  const likeBtn: HTMLButtonElement | null = byId<HTMLButtonElement>("likeBtn");
  likeBtn?.addEventListener("click", () => likeMovie(likeBtn));

  byId("playVideoBtn")?.addEventListener("click", () => {
    showToast("🎬 Lecture en cours... (Démo)", "success");
  });

  document.querySelectorAll<HTMLElement>(".rating-star").forEach((btn: HTMLElement) => {
    btn.addEventListener("click", () => {
      selectRating(Number.parseInt(btn.dataset.rating ?? "0", 10));
    });
  });

  const reviewForm: HTMLFormElement | null = byId<HTMLFormElement>("reviewForm");
  reviewForm?.addEventListener("submit", handleReviewSubmit);

  const commentInput: HTMLTextAreaElement | null = byId<HTMLTextAreaElement>("reviewComment");
  commentInput?.addEventListener("focus", () => {
    commentInput.style.borderColor = "var(--primary)";
  });
  commentInput?.addEventListener("blur", () => {
    commentInput.style.borderColor = "var(--border)";
  });

  document.querySelectorAll<HTMLElement>(".episode-row").forEach((row: HTMLElement) => {
    row.addEventListener("mouseover", () => {
      row.style.background = "rgba(124,92,252,0.05)";
    });
    row.addEventListener("mouseout", () => {
      row.style.background = "transparent";
    });
  });

  // Video progress tracking
  const video: HTMLVideoElement | null = byId<HTMLVideoElement>("videoPlayer");
  if (video) {
    const movieId: string = video.dataset.movieId ?? "";
    let lastReport: number = 0;
    video.addEventListener("timeupdate", () => {
      if (video.duration) {
        const progress: number = (video.currentTime / video.duration) * 100;
        if (progress - lastReport >= 5) {
          lastReport = progress;
          void fetch(apiUrl(`/api/movies/${movieId}/progress`), {
            method: "POST",
            headers: { "Content-Type": "application/json", "X-CSRFToken": getCsrfToken() },
            body: JSON.stringify({ progress }),
            signal,
          }).catch(() => undefined);
        }
      }
    });
  }
}

/** Valeur de la note sélectionnée (0 tant qu'aucune étoile n'est cliquée). */
export function getSelectedRating(): number {
  return selectedRating;
}
