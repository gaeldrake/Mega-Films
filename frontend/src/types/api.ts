/**
 * Types des réponses de l'API StreamVault.
 *
 * Chaque interface est déduite du code Python réel :
 * - entités : méthodes `to_dict()` de `app/models.py` ;
 * - réponses : corps JSON retournés par les routes de `app/routes/`.
 * Les champs issus de colonnes nullable SQLAlchemy sont typés `| null`.
 */

// ---------------------------------------------------------------- entités

/** Genre de film — `Genre.to_dict()` (app/models.py). */
export interface Genre {
  id: number;
  name: string;
  slug: string;
  icon: string | null;
}

/** Acteur — `Actor.to_dict()` (app/models.py). */
export interface Actor {
  id: number;
  name: string;
  photo: string | null;
}

/** Genre musical — `MusicGenre.to_dict()` (app/models.py). */
export interface MusicGenre {
  id: number;
  name: string;
  slug: string;
}

/** Artiste — `Artist.to_dict()` (app/models.py). */
export interface Artist {
  id: number;
  name: string;
  slug: string;
  photo: string | null;
  verified: boolean | null;
  monthly_listeners: number | null;
}

/** Album — `Album.to_dict()` (app/models.py). */
export interface Album {
  id: number;
  title: string;
  slug: string;
  cover: string | null;
  artist: Artist | null;
  release_date: string | null;
  album_type: string | null;
}

/** Film (vue liste) — `Movie.to_dict()` (app/models.py). */
export interface Movie {
  id: number;
  title: string;
  slug: string;
  year: number;
  rating: number | null;
  quality: string | null;
  access_type: string | null;
  poster: string | null;
  content_type: string | null;
  genres: Genre[];
  /** Durée formatée côté Python (`duration_formatted`, toujours une chaîne). */
  duration: string;
  is_trending: boolean | null;
  is_featured: boolean | null;
  views_count: number | null;
}

/** Film (vue détail) — `Movie.to_dict(detail=True)`. */
export interface MovieDetail extends Movie {
  original_title: string | null;
  description: string | null;
  director: string | null;
  backdrop: string | null;
  trailer_url: string | null;
  actors: Actor[];
  language: string | null;
  subtitles: string[];
  age_rating: string | null;
  release_date: string | null;
  votes_count: number | null;
  created_at: string;
  /** Présents sur `GET /api/movies/by-slug/<slug>` uniquement. */
  episodes?: Episode[];
  similar_movies?: Movie[];
  in_watchlist?: boolean;
  /** Reprise de lecture (by-slug, utilisateur connecté). */
  resume_position_seconds?: number;
  resume_episode_id?: number | null;
}

/** Épisode de série — `Episode.to_dict()` (app/models.py). */
export interface Episode {
  id: number;
  season: number;
  episode_number: number;
  title: string;
  description: string | null;
  duration: number | null;
  thumbnail: string | null;
  video_file?: string | null;
}

/** Piste musicale (vue liste) — `Track.to_dict()` (app/models.py). */
export interface Track {
  id: number;
  title: string;
  slug: string;
  artist: Artist | null;
  cover: string | null;
  duration: number | null;
  duration_formatted: string;
  access_type: string | null;
  play_count: number | null;
  is_trending: boolean | null;
  is_explicit: boolean | null;
  genres: MusicGenre[];
}

/** Piste musicale (vue détail) — `Track.to_dict(detail=True)`. */
export interface TrackDetail extends Track {
  album: Album | null;
  lyrics: string | null;
  download_count: number | null;
  release_date: string | null;
}

/** Utilisateur (vue publique) — `User.to_dict()` sans le flag privé. */
export interface UserPublic {
  id: number;
  username: string;
  avatar: string | null;
  plan: string | null;
  is_premium: boolean;
  created_at: string | null;
}

/** Utilisateur (vue privée) — `User.to_dict(include_private=True)`. */
export interface UserPrivate extends UserPublic {
  email: string;
  bio: string | null;
  is_verified: boolean | null;
  is_admin: boolean | null;
  last_login: string | null;
  subscription_ends_at: string | null;
  stripe_customer_id: string | null;
}

/** Auteur d'un avis — champ `user` de `Review.to_dict()` (app/models.py). */
export interface ReviewUser {
  id: number;
  username: string;
  avatar: string | null;
}

/** Avis — `Review.to_dict()` (app/models.py). */
export interface Review {
  id: number;
  user: ReviewUser | null;
  rating: number;
  comment: string | null;
  created_at: string;
}

/** Playlist — `Playlist.to_dict()` (app/models.py). */
export interface Playlist {
  id: number;
  name: string | null;
  description: string | null;
  cover: string | null;
  is_public: boolean | null;
  track_count: number;
  created_at: string;
}

/** Paiement — `Payment.to_dict()` (app/models.py). */
export interface Payment {
  id: number;
  amount: number;
  currency: string | null;
  plan: string;
  status: string | null;
  created_at: string;
}

// ---------------------------------------------------------------- réponses API

/** Suggestion de recherche — `GET /api/search/suggestions` (app/routes/api_search.py). */
export interface SearchSuggestion {
  type: "movie" | "track";
  title: string;
  subtitle: string;
  image: string | null;
  url: string;
}

/** `GET /api/search/suggestions` → `{status, data}`. */
export interface SearchSuggestionsResponse {
  status: string;
  data: SearchSuggestion[];
}

/** `GET /api/search/` → `{status, query, total_results, data:{movies?,tracks?,artists?}}`. */
export interface GlobalSearchResponse {
  status: string;
  query: string;
  total_results: number;
  data: {
    movies?: Movie[];
    tracks?: Track[];
    artists?: Artist[];
  };
}

/**
 * Notification renvoyée au client — `_get_user_notifications()`
 * (app/routes/api_notifications.py).
 */
export interface AppNotification {
  id: number;
  type: string;
  icon: string;
  title: string;
  message: string;
  link: string;
  is_read: boolean;
  time_ago: string;
}

/** `GET /api/notifications/` → `{status, data, unread_count}`. */
export interface NotificationsResponse {
  status: string;
  data: AppNotification[];
  unread_count: number;
}

/** `POST /api/notifications/mark-read` et `POST /api/notifications/<id>/read`. */
export interface MarkReadResponse {
  status: string;
  message?: string;
}

/**
 * Événement du flux SSE notifications (`GET /api/notifications/stream`) :
 * `{type: "connected"}`, `{type: "ping"}` ou notification poussée
 * (le client lit `title`).
 */
export interface NotificationStreamEvent {
  type?: string;
  title?: string;
}

/** Raison affichée dans les recommandations — `_generate_reasons()` (api_recommendations.py). */
export interface RecommendationReason {
  icon: string;
  text: string;
}

/** `GET /api/recommendations/for-you` → `{status, data:{movies, tracks, reasons}}`. */
export interface ForYouResponse {
  status: string;
  data: {
    movies: Movie[];
    tracks: Track[];
    reasons: RecommendationReason[];
  };
}

/** Message de chat — construit par `send_message` (app/routes/api_chat.py). */
export interface ChatMessage {
  type: "message";
  id: number;
  user: {
    id: number;
    username: string;
    avatar: string | null;
    plan: string | null;
    is_premium: boolean;
  };
  text: string;
  timestamp: string;
  time_str: string;
}

/** `POST /api/chat/send/<room_id>` → `{status, message: ChatMessage}`. */
export interface ChatSendResponse {
  status: string;
  message: ChatMessage;
}

/** `GET /api/chat/viewers/<room_id>` → `{status, count}`. */
export interface ChatViewersResponse {
  status: string;
  count: number;
}

/** `GET /api/chat/history/<room_id>` → `{status, data, viewers}`. */
export interface ChatHistoryResponse {
  status: string;
  data: ChatMessage[];
  viewers: number;
}

/** Événements du flux SSE chat (`GET /api/chat/stream/<room_id>`). */
export type ChatStreamEvent =
  | { type: "history"; messages: ChatMessage[] }
  | { type: "viewers"; count: number }
  | { type: "ping" }
  | ChatMessage;

/** `POST /auth/api/register` → `{status, message, user, access_token, refresh_token}`. */
export interface RegisterResponse {
  status: string;
  message: string;
  user: UserPrivate;
  access_token: string;
  refresh_token: string;
}

/** `POST /auth/api/login` → `{status, message, user, access_token, refresh_token}`. */
export interface LoginResponse {
  status: string;
  message: string;
  user: UserPrivate;
  access_token: string;
  refresh_token: string;
}

/** `GET /auth/api/me` → `{status, user}`. */
export interface MeResponse {
  status: string;
  user: UserPrivate;
}

/** Pagination de `GET /api/movies/` (app/routes/api_movies.py). */
export interface MoviesPagination {
  total: number;
  pages: number;
  current_page: number;
  per_page: number;
  has_next: boolean;
  has_prev: boolean;
}

/** `GET /api/movies/` → `{status, data, pagination}`. */
export interface MoviesListResponse {
  status: string;
  data: Movie[];
  pagination: MoviesPagination;
}

/** `GET /api/movies/genres` → `{status, data}`. */
export interface GenresResponse {
  status: string;
  data: Genre[];
}

/** `GET /api/csrf` → jeton CSRF + configuration publique (api_public.py). */
export interface CsrfConfigResponse {
  status: string;
  csrf_token: string;
  app_name: string;
  current_year: number;
  stripe_key: string;
}

/** `POST /auth/api/refresh` → `{status, access_token}`. */
export interface RefreshResponse {
  status: string;
  access_token: string;
}

/** `POST /auth/api/logout` → `{status, message}`. */
export interface LogoutResponse {
  status: string;
  message: string;
}

/** `POST /auth/api/forgot-password` et `POST /auth/api/reset-password` → `{status, message}`. */
export interface PasswordResetResponse {
  status: string;
  message: string;
}

/** Statistiques du profil — champ `stats` de `GET /api/users/profile`. */
export interface ProfileStats {
  watchlist_count: number;
  history_count: number;
}

/** `GET /api/users/profile` → `{status, data: UserPrivate & {stats}}`. */
export interface ProfileResponse {
  status: string;
  data: UserPrivate & { stats: ProfileStats };
}

/** `PUT /api/users/profile` → `{status, message, data: UserPrivate}`. */
export interface UpdateProfileResponse {
  status: string;
  message: string;
  data: UserPrivate;
}

/** `POST /api/users/change-password` → `{status, message}`. */
export interface ChangePasswordResponse {
  status: string;
  message: string;
}

/** `POST /api/movies/<id>/watchlist` → `{status, message, in_watchlist}`. */
export interface WatchlistToggleResponse {
  status: string;
  message: string;
  in_watchlist: boolean;
}

/** `POST /api/movies/<id>/reviews` → `{status, message}`. */
export interface ReviewPostResponse {
  status: string;
  message: string;
}

/** `POST /api/movies/<id>/progress` → `{status}`. */
export interface ProgressResponse {
  status: string;
}

/** `POST /api/music/tracks/<id>/play` → `{status, play_count}`. */
export interface PlayTrackResponse {
  status: string;
  play_count: number;
}

/** `GET /api/music/tracks/<id>/download` → `{status, download_url, filename}`. */
export interface DownloadTrackResponse {
  status: string;
  download_url: string;
  filename: string;
}

/**
 * `POST /api/subscriptions/create-checkout` : soit une redirection Stripe
 * (`checkout_url` + `session_id`), soit le mode démo (`message` + `user`).
 */
export type SubscriptionCheckoutResponse =
  | { status: string; checkout_url: string; session_id: string }
  | { status: string; message: string; user: UserPrivate };

/** `POST /api/subscriptions/cancel` → `{status, message}`. */
export interface SubscriptionCancelResponse {
  status: string;
  message: string;
}

/** `GET /api/subscriptions/status` → `{status, data:{plan, is_premium, subscription_ends_at, max_screens}}`. */
export interface SubscriptionStatusResponse {
  status: string;
  data: {
    plan: string | null;
    is_premium: boolean;
    subscription_ends_at: string | null;
    max_screens: number;
  };
}

/** `GET /api/users/count` (admin) → `{status, count, total_count, premium_count}`. */
export interface UsersCountResponse {
  status: string;
  count: number;
  total_count: number;
  premium_count: number;
}

/** `POST /admin/users/<id>/change-plan` → `{status, plan}`. */
export interface ChangePlanResponse {
  status: string;
  plan: string;
}

/** `GET /api/movies/trending` → `{status, data}`. */
export interface TrendingMoviesResponse {
  status: string;
  data: Movie[];
}

/** `GET /api/movies/featured` → `{status, data}`. */
export type FeaturedMoviesResponse = TrendingMoviesResponse;

/** `GET /api/music/tracks/trending` → `{status, data}`. */
export interface TrendingTracksResponse {
  status: string;
  data: Track[];
}

/** `GET /api/home/stats` → `{status, data:{movies, tracks, artists}}`. */
export interface HomeStatsResponse {
  status: string;
  data: {
    movies: number;
    tracks: number;
    artists: number;
  };
}

/** Pagination de `GET /api/music/tracks` (api_music.py). */
export interface MusicPagination {
  total: number;
  pages: number;
  current_page: number;
  has_next: boolean;
  has_prev: boolean;
}

/** `GET /api/music/tracks` → `{status, data, pagination}`. */
export interface MusicTracksResponse {
  status: string;
  data: Track[];
  pagination: MusicPagination;
}

/** `GET /api/music/artists` → `{status, data}`. */
export interface ArtistsResponse {
  status: string;
  data: Artist[];
}

/** Entrée de `GET /api/users/watchlist` — `{type, item, added_at}`. */
export interface WatchlistListItem {
  type: string;
  item: Movie | Track;
  added_at: string | null;
}

/** `GET /api/users/watchlist` → `{status, data}`. */
export interface WatchlistListResponse {
  status: string;
  data: WatchlistListItem[];
}

/** Entrée de `GET /api/users/history` — `{progress, watched_at, type?, item?}`. */
export interface HistoryListItem {
  progress: number;
  position_seconds?: number;
  episode_id?: number | null;
  watched_at: string | null;
  type?: string;
  item?: Movie | Track;
}

/** `GET /api/users/history` → `{status, data, pagination}`. */
export interface HistoryListResponse {
  status: string;
  data: HistoryListItem[];
  pagination: {
    total: number;
    current_page: number;
  };
}

/** `GET /api/users/payments` → `{status, data}`. */
export interface PaymentsListResponse {
  status: string;
  data: Payment[];
}

/** Utilisateur côté admin (`_admin_user_dict` de api_admin.py). */
export interface AdminUser {
  id: number;
  username: string;
  email: string;
  avatar: string;
  plan: string;
  is_premium: boolean;
  is_admin: boolean;
  is_active: boolean;
  is_verified: boolean;
  created_at: string | null;
  subscription_ends_at: string | null;
}

/** Pagination des listes admin (`_pagination_dict`). */
export interface AdminPagination {
  total: number;
  pages: number;
  page: number;
  current_page: number;
  per_page: number;
  has_next: boolean;
  has_prev: boolean;
  next_num: number | null;
  prev_num: number | null;
}

/** Compteurs du tableau de bord admin. */
export interface AdminDashboardStats {
  total_users: number;
  premium_users: number;
  total_movies: number;
  total_tracks: number;
  total_artists: number;
  total_reviews: number;
  monthly_revenue: number;
}

/** `GET /api/admin/dashboard` → `{status, data}`. */
export interface AdminDashboardResponse {
  status: string;
  data: {
    stats: AdminDashboardStats;
    recent_users: AdminUser[];
    popular_movies: Movie[];
    popular_tracks: Track[];
  };
}

/** `GET /api/admin/movies` → `{status, data, pagination}` (lignes = `Movie.to_dict()` + `is_published`). */
export interface AdminMoviesResponse {
  status: string;
  data: MovieDetail[];
  pagination: AdminPagination;
}

/** `GET /api/admin/tracks` → `{status, data, pagination}`. */
export interface AdminTracksResponse {
  status: string;
  data: Track[];
  pagination: AdminPagination;
}

/** `GET /api/admin/users` → `{status, data, pagination}`. */
export interface AdminUsersResponse {
  status: string;
  data: AdminUser[];
  pagination: AdminPagination;
}

/** Compteurs de `GET /api/admin/stats`. */
export interface AdminStatsCounters {
  users: number;
  premium_users: number;
  basic_users: number;
  family_users: number;
  total_views: number;
  total_plays: number;
  new_users: number;
  revenue: number;
  movies: number;
  tracks: number;
}

/** `GET /api/admin/stats` → `{status, data}`. */
export interface AdminStatsResponse {
  status: string;
  data: {
    stats: AdminStatsCounters;
    top_movies: Movie[];
    top_tracks: Track[];
  };
}

/** `GET /api/admin/settings` → compteurs de l'onglet base de données. */
export interface AdminSettingsResponse {
  status: string;
  data: {
    users: number;
    movies: number;
    tracks: number;
    reviews: number;
    contact_email?: string;
    mail_default_sender?: string;
  };
}

// ---------------------------------------------------------------- profils

/** Profil de visionnage — `Profile.to_dict()` (app/models.py, étape 5). */
export interface ViewingProfile {
  id: number;
  user_id: number;
  name: string;
  avatar: string | null;
  is_kid: boolean;
  is_default: boolean;
  created_at: string | null;
}

/** `GET /api/users/profiles` → profils + actif + limite du plan. */
export interface ProfilesResponse {
  status: string;
  data: {
    profiles: ViewingProfile[];
    active_profile_id: number | null;
    limit: number;
    plan: string;
  };
}

/** `POST/PUT /api/users/profiles[...]` → le profil créé/modifié. */
export interface ViewingProfileResponse {
  status: string;
  data: ViewingProfile;
}

/** `POST /api/users/profiles/<id>/select` → profil actif. */
export interface SelectProfileResponse {
  status: string;
  data: {
    active_profile: ViewingProfile;
  };
}

// ---------------------------------------------------------------- TMDB (admin)

export interface TmdbAttribution {
  text: string;
  url: string;
}

export interface TmdbStatusData {
  service: string;
  enabled: boolean;
  configured: boolean;
  attribution: TmdbAttribution;
}

export interface TmdbStatusResponse {
  status: string;
  data: TmdbStatusData;
  attribution: TmdbAttribution;
}

export interface TmdbSearchItem {
  tmdb_id: number;
  media_type: string;
  title: string;
  original_title: string;
  year: number | null;
  overview: string;
  poster_url: string | null;
  backdrop_url: string | null;
  vote_average: number | null;
}

export interface TmdbSearchResponse {
  status: string;
  data: {
    page: number;
    total_pages: number | null;
    total_results: number | null;
    results: TmdbSearchItem[];
  };
  attribution: TmdbAttribution;
}

export interface TmdbPreviewField {
  field: string;
  label: string;
  current: unknown;
  incoming: unknown;
  state: "create" | "fill" | "keep" | "same";
  default_apply: boolean;
  can_overwrite: boolean;
}

export interface TmdbPreviewData {
  tmdb_id: number;
  media_type: string;
  content_type: string;
  imdb_id: string | null;
  number_of_seasons: number | null;
  existing_movie: { id: number; title: string; slug: string } | null;
  fields: TmdbPreviewField[];
}

export interface TmdbPreviewResponse {
  status: string;
  data: TmdbPreviewData;
  attribution: TmdbAttribution;
}

export interface TmdbImportResponse {
  status: string;
  data: {
    movie: MovieDetail;
    created: boolean;
    applied_fields: string[];
    skipped_fields: string[];
    tmdb: { tmdb_id: number; media_type: string; imdb_id: string | null };
  };
  attribution: TmdbAttribution;
}
