/**
 * Page `/profile` migrée : en-tête, watchlist, historique, paiements et
 * paramètres remplis via les API utilisateur existantes. Les formulaires
 * (édition, mot de passe, avatar) restent gérés par profile.ts.
 * Visiteur → redirection vers /auth/login (comme @login_required).
 */

import { API_BASE, api, errorMessage } from "./api";
import { byId, escapeHtml, safeUrl } from "./dom";
import { spaNavigate, spaReload } from "./nav";
import { initProfilePage } from "./profile";
import { bindMovieCards } from "./recommendations";
import type { PageContext } from "./router";
import { setTextById, setVisibleById } from "./shell";
import type {
  HistoryListItem,
  HistoryListResponse,
  Movie,
  Payment,
  PaymentsListResponse,
  ProfileResponse,
  UserPrivate,
  WatchlistListItem,
  WatchlistListResponse,
} from "./types/api";

const MONTHS_EN: readonly string[] = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

/** « Membre depuis December 2024 » — format `%B %Y` du template Jinja. */
function memberSince(iso: string | null): string {
  const match: RegExpMatchArray | null = iso?.match(/^(\d{4})-(\d{2})/) ?? null;
  if (!match) return "";
  const month: string = MONTHS_EN[Number.parseInt(match[2], 10) - 1] ?? "";
  return `Membre depuis ${month} ${match[1]}`;
}

/** `2024-12-31T…` → `31/12/2024` (format `%d/%m/%Y` de Jinja). */
function formatDateFr(iso: string | null): string {
  const match: RegExpMatchArray | null = iso?.match(/^(\d{4})-(\d{2})-(\d{2})/) ?? null;
  return match ? `${match[3]}/${match[2]}/${match[1]}` : "";
}

/** `2024-12-31T23:05…` → `31/12/2024 à 23:05` (format du template). */
function formatDateTimeFr(iso: string | null): string {
  const match: RegExpMatchArray | null = iso?.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/) ?? null;
  return match ? `${match[3]}/${match[2]}/${match[1]} à ${match[4]}:${match[5]}` : "";
}

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function posterUrl(raw: string | null, id: number): string {
  const value: string = raw?.trim() ?? "";
  if (!value) return `https://picsum.photos/seed/${id}/400/600`;
  return safeUrl(value.startsWith("uploads/") ? `${API_BASE}/static/${value}` : value);
}

function avatarUrl(user: UserPrivate): string {
  const avatar: string = user.avatar?.trim() ?? "";
  if (avatar && avatar !== "default_avatar.png") {
    return safeUrl(
      avatar.startsWith("/") || /^https?:\/\//i.test(avatar) ? avatar : `${API_BASE}/static/${avatar}`,
    );
  }
  return `https://ui-avatars.com/api/?name=${encodeURIComponent(user.username)}&background=6C5CE7&color=fff&size=200`;
}

function renderHeader(user: UserPrivate & { stats?: unknown }): void {
  const img: HTMLImageElement | null = byId<HTMLImageElement>("profileAvatarImg");
  if (img) img.src = avatarUrl(user);
  setTextById("profileUsername", user.username);
  setTextById("profileEmail", user.email);
  setTextById("profileMemberSince", memberSince(user.created_at));

  const badge: HTMLElement | null = byId("profilePlanBadge");
  if (badge) {
    badge.className = `badge ${user.is_premium ? "badge-premium" : "badge-free"}`;
    badge.innerHTML = user.is_premium
      ? `<i class="fas fa-crown"></i> ${escapeHtml(capitalize(user.plan ?? "premium"))}`
      : "Plan Gratuit";
  }
  setVisibleById("profileUpgradeLink", !user.is_premium);

  const usernameInput: HTMLInputElement | null = byId<HTMLInputElement>("editUsername");
  if (usernameInput) usernameInput.value = user.username;
  const emailInput: HTMLInputElement | null = byId<HTMLInputElement>("editEmail");
  if (emailInput) emailInput.value = user.email;
  const bioInput: HTMLTextAreaElement | null = byId<HTMLTextAreaElement>("editBio");
  if (bioInput) bioInput.value = user.bio ?? "";
}

function watchlistMovieCard(movie: Movie): string {
  return `
                    <div class="movie-card" data-movie-slug="${escapeHtml(movie.slug)}">
                        <div class="movie-poster">
                            <img src="${posterUrl(movie.poster, movie.id)}" alt="${escapeHtml(movie.title)}" loading="lazy">
                            <div class="overlay"><div class="play-overlay-btn"><i class="fas fa-play"></i></div></div>
                        </div>
                        <div class="movie-info">
                            <h3>${escapeHtml(movie.title)}</h3>
                            <div class="movie-meta">
                                <span class="rating"><i class="fas fa-star"></i> ${escapeHtml(movie.rating)}</span>
                                <span>${escapeHtml(movie.year)}</span>
                            </div>
                        </div>
                    </div>`;
}

function renderWatchlist(items: WatchlistListItem[]): void {
  const container: HTMLElement | null = byId("watchlistContent");
  if (!container) return;
  const movies: Movie[] = items
    .filter((item: WatchlistListItem) => item.type === "movie")
    .map((item: WatchlistListItem) => item.item as Movie);

  container.innerHTML =
    movies.length > 0
      ? `<div class="catalog-grid">${movies.map(watchlistMovieCard).join("")}</div>`
      : `<div style="text-align:center;padding:var(--space-60) var(--space-20);color:var(--text-muted);">
                <i class="fas fa-bookmark" style="font-size:var(--font-size-page);margin-bottom:12px;"></i>
                <p>Votre liste est vide. Ajoutez des films depuis le catalogue.</p>
                <a href="/movies" class="btn btn-outline btn-sm" style="margin-top:12px;">Explorer</a>
            </div>`;
  bindMovieCards(container);
  setTextById("tabCountWatchlist", `Ma Liste (${movies.length})`);
}

function historyRow(entry: HistoryListItem): string {
  const movie: Movie = entry.item as Movie;
  const progress: number = entry.progress ?? 0;
  return `
                <div style="display:flex;align-items:center;gap:var(--space-16);padding:var(--space-16) var(--space-20);border-bottom:var(--border-width) solid rgba(255,255,255,0.03);">
                    <img src="${escapeHtml(movie.poster || "")}" style="width:50px;height:70px;border-radius:var(--radius-8);object-fit:cover;">
                    <div style="flex:1;">
                        <div style="font-weight:600;">${escapeHtml(movie.title)}</div>
                        <div style="font-size:var(--font-size-xs);color:var(--text-muted);">${formatDateTimeFr(entry.watched_at)}</div>
                    </div>
                    <div style="width:100px;">
                        <div style="height:4px;background:var(--border);border-radius:var(--radius-2);overflow:hidden;">
                            <div style="height:100%;width:${escapeHtml(progress)}%;background:var(--accent);border-radius:var(--radius-2);"></div>
                        </div>
                        <div style="text-align:center;font-size:var(--font-size-2xs);color:var(--text-muted);margin-top:4px;">${Math.trunc(progress)}%</div>
                    </div>
                </div>`;
}

function renderHistory(entries: HistoryListItem[]): void {
  const container: HTMLElement | null = byId("historyContent");
  if (!container) return;
  const movies: HistoryListItem[] = entries.filter(
    (entry: HistoryListItem) => entry.type === "movie" && entry.item,
  );

  container.innerHTML =
    movies.length > 0
      ? `<div style="background:var(--bg-card);border:var(--border-width) solid var(--border);border-radius:var(--radius-lg);overflow:hidden;">${movies.map(historyRow).join("")}</div>`
      : `<p style="text-align:center;color:var(--text-muted);padding:var(--space-60);">Aucun historique.</p>`;
  setTextById("tabCountHistory", `Historique (${movies.length})`);
}

function paymentRow(payment: Payment): string {
  return `
                        <tr style="border-bottom:var(--border-width) solid rgba(255,255,255,0.03);">
                            <td style="padding:var(--space-12) var(--space-20);font-size:var(--font-size-md);">${formatDateFr(payment.created_at)}</td>
                            <td style="padding:var(--space-12) var(--space-20);"><span class="badge badge-premium">${escapeHtml(capitalize(payment.plan))}</span></td>
                            <td style="padding:var(--space-12) var(--space-20);text-align:right;font-weight:700;">${escapeHtml(payment.amount)}€</td>
                            <td style="padding:var(--space-12) var(--space-20);text-align:center;">
                                <span class="badge ${payment.status === "completed" ? "badge-free" : "badge-new"}">${escapeHtml(payment.status)}</span>
                            </td>
                        </tr>`;
}

function renderPayments(payments: Payment[]): void {
  const container: HTMLElement | null = byId("paymentsContent");
  if (!container) return;

  container.innerHTML =
    payments.length > 0
      ? `<div style="background:var(--bg-card);border:var(--border-width) solid var(--border);border-radius:var(--radius-lg);overflow:hidden;">
                <table style="width:100%;border-collapse:collapse;">
                    <thead>
                        <tr style="border-bottom:var(--border-width) solid var(--border);">
                            <th style="padding:var(--space-14) var(--space-20);text-align:left;color:var(--text-muted);font-size:var(--font-size-xs);">Date</th>
                            <th style="padding:var(--space-14) var(--space-20);text-align:left;color:var(--text-muted);font-size:var(--font-size-xs);">Plan</th>
                            <th style="padding:var(--space-14) var(--space-20);text-align:right;color:var(--text-muted);font-size:var(--font-size-xs);">Montant</th>
                            <th style="padding:var(--space-14) var(--space-20);text-align:center;color:var(--text-muted);font-size:var(--font-size-xs);">Statut</th>
                        </tr>
                    </thead>
                    <tbody>${payments.map(paymentRow).join("")}</tbody>
                </table>
            </div>`
      : `<p style="text-align:center;color:var(--text-muted);padding:var(--space-60);">Aucun paiement effectué.</p>`;
  setTextById("tabCountPayments", `Paiements (${payments.length})`);
}

function showError(error: unknown): void {
  setVisibleById("profileLoading", false);
  setTextById(
    "profileErrorMessage",
    errorMessage(error, "Impossible de charger votre profil."),
  );
  setVisibleById("profileError", true);
}

export async function mountPage(ctx: PageContext): Promise<void> {
  const currentUser: UserPrivate | null = ctx.user;
  if (!currentUser) {
    spaNavigate("/auth/login");
    return;
  }
  initProfilePage(ctx.signal);
  byId("profileRetryBtn")?.addEventListener("click", () => {
    spaReload();
  });
  try {
    const [profile, watchlist, history, payments] = await Promise.all([
      api.get<ProfileResponse>("/api/users/profile", ctx.signal),
      api.get<WatchlistListResponse>("/api/users/watchlist", ctx.signal),
      api.get<HistoryListResponse>("/api/users/history", ctx.signal),
      api.get<PaymentsListResponse>("/api/users/payments", ctx.signal),
    ]);
    if (ctx.signal.aborted) return;
    renderHeader(profile.data);
    renderWatchlist(watchlist.data);
    renderHistory(history.data);
    renderPayments(payments.data);
    setVisibleById("profileLoading", false);
    setVisibleById("profileContent", true);
  } catch (error) {
    if (!ctx.signal.aborted) showError(error);
  }
}
