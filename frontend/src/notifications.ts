/**
 * Notifications en temps réel : cloche dans la barre de navigation,
 * liste déroulante et flux SSE (`/api/notifications/stream`).
 */

import { apiUrl, api } from "./api";
import { byId, escapeHtml, getAppConfig, safeUrl } from "./dom";
import { showToast } from "./ui";
import type {
  AppNotification,
  MarkReadResponse,
  NotificationStreamEvent,
  NotificationsResponse,
} from "./types/api";

let notifCount: number = 0;
let sseNotif: EventSource | null = null;

export function initNotifications(): void {
  if (!getAppConfig().isAuthenticated) return;
  if (byId("notifBtn")) return; // déjà initialisé (session SPA)

  const navActions: HTMLElement | null = document.querySelector(".nav-actions");
  if (!navActions) return;

  const wrapper: HTMLDivElement = document.createElement("div");
  wrapper.style.cssText = "position:relative;";
  wrapper.innerHTML = `
    <button class="notif-bell" id="notifBtn" title="Notifications">
      <i class="fas fa-bell"></i>
      <span class="notif-badge" id="notifBadge" style="display:none;">0</span>
    </button>
    <div class="notif-dropdown" id="notifDropdown">
      <div class="notif-header">
        <h4>Notifications</h4>
        <button id="notifMarkAllBtn" type="button">Tout marquer lu</button>
      </div>
      <div id="notifList" style="max-height:360px;overflow-y:auto;">
        <div style="padding:var(--space-32);text-align:center;color:var(--text-muted);">
          <i class="fas fa-spinner fa-spin"></i>
        </div>
      </div>
    </div>
  `;

  const themeBtn: HTMLElement | null = document.getElementById("themeToggle");
  if (themeBtn) {
    navActions.insertBefore(wrapper, themeBtn.nextSibling);
  } else {
    navActions.insertBefore(wrapper, navActions.firstChild);
  }

  byId("notifBtn")?.addEventListener("click", (e: MouseEvent) => {
    e.stopPropagation();
    toggleNotifDropdown();
  });

  byId("notifMarkAllBtn")?.addEventListener("click", () => {
    void markAllRead();
  });

  document.addEventListener("click", () => {
    closeNotificationDropdown();
  });

  void loadNotifications();
}

export function closeNotificationDropdown(): void {
  byId("notifDropdown")?.classList.remove("active");
}

function toggleNotifDropdown(): void {
  const dropdown: HTMLElement | null = byId("notifDropdown");
  if (!dropdown) return;
  dropdown.classList.toggle("active");
  if (dropdown.classList.contains("active")) void loadNotifications();
}

async function loadNotifications(): Promise<void> {
  try {
    const data: NotificationsResponse = await api.get<NotificationsResponse>("/api/notifications/");
    renderNotifications(data.data, data.unread_count);
  } catch {
    /* ignore */
  }
}

function renderNotifications(notifications: AppNotification[], unreadCount: number): void {
  const list: HTMLElement | null = byId("notifList");
  const badge: HTMLElement | null = byId("notifBadge");
  if (!list) return;

  notifCount = unreadCount;

  if (badge) {
    badge.textContent = String(unreadCount);
    badge.style.display = unreadCount > 0 ? "flex" : "none";
  }

  if (!notifications.length) {
    list.innerHTML =
      '<div style="padding:var(--space-32);text-align:center;color:var(--text-muted);"><i class="fas fa-bell-slash" style="font-size:var(--font-size-xl);margin-bottom:8px;display:block;"></i>Aucune notification</div>';
    return;
  }

  list.innerHTML = notifications
    .map(
      (n: AppNotification) => `
    <div class="notif-item ${n.is_read ? "" : "unread"}" data-notif-id="${escapeHtml(n.id)}" data-notif-link="${safeUrl(n.link)}">
      <div class="notif-icon ${escapeHtml(n.type)}"><i class="fas ${escapeHtml(n.icon)}"></i></div>
      <div class="notif-content" style="flex:1;min-width:0;">
        <p><strong>${escapeHtml(n.title)}</strong><br>${escapeHtml(n.message)}</p>
        <span>${escapeHtml(n.time_ago)}</span>
      </div>
    </div>
  `,
    )
    .join("");

  list.querySelectorAll<HTMLElement>(".notif-item").forEach((el: HTMLElement) => {
    el.addEventListener("click", () => {
      handleNotifClick(el.dataset.notifLink, el.dataset.notifId);
    });
  });
}

function handleNotifClick(link: string | undefined, id: string | undefined): void {
  void api
    .post<MarkReadResponse>(`/api/notifications/${id}/read`)
    .catch(() => undefined);
  closeNotificationDropdown();
  if (link) window.location.href = link;
}

async function markAllRead(): Promise<void> {
  await api.post<MarkReadResponse>("/api/notifications/mark-read").catch(() => undefined);
  const badge: HTMLElement | null = byId("notifBadge");
  if (badge) badge.style.display = "none";
  document.querySelectorAll(".notif-item.unread").forEach((el: Element) => el.classList.remove("unread"));
  showToast("Toutes les notifications sont lues", "success");
}

export function connectNotificationSSE(): void {
  if (sseNotif) sseNotif.close();

  const evtSource: EventSource = new EventSource(apiUrl("/api/notifications/stream"), { withCredentials: true });
  sseNotif = evtSource;

  evtSource.onmessage = (e: MessageEvent<string>) => {
    try {
      const parsed: unknown = JSON.parse(e.data);
      if (typeof parsed !== "object" || parsed === null) return;
      const data: NotificationStreamEvent = parsed as NotificationStreamEvent;
      if (data.type === "ping" || data.type === "connected") return;
      notifCount++;
      const badge: HTMLElement | null = byId("notifBadge");
      if (badge) {
        badge.textContent = String(notifCount);
        badge.style.display = "flex";
        badge.style.animation = "none";
        requestAnimationFrame(() => {
          badge.style.animation = "pulse 2s infinite";
        });
      }
      showToast(`🔔 ${data.title || "Nouvelle notification"}`, "info");
    } catch {
      /* ignore */
    }
  };

  evtSource.onerror = (): void => {
    evtSource.close();
    sseNotif = null;
    // Vérifier si la session est encore valide avant de reconnecter
    fetch(apiUrl("/api/notifications/"), { credentials: "include" })
      .then((r: Response) => {
        if (r.ok) setTimeout(connectNotificationSSE, 5000); // réseau temporaire
        // 401/403 → pas de reconnexion
      })
      .catch(() => {
        setTimeout(connectNotificationSSE, 10000); // perte réseau
      });
  };
}

/** Déconnecte le flux SSE et retire la cloche de la navbar (déconnexion). */
export function disconnectNotifications(): void {
  if (sseNotif) {
    sseNotif.close();
    sseNotif = null;
  }
  notifCount = 0;
  const btn: HTMLElement | null = byId("notifBtn");
  btn?.parentElement?.remove();
}
