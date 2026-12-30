/**
 * Chat en direct des pages de lecture : connexion SSE à la salle du film,
 * envoi de messages et compteur de spectateurs.
 */

import { apiUrl, api, errorMessage } from "./api";
import { byId, escapeHtml, getAppConfig } from "./dom";
import { showToast } from "./ui";
import type { ChatMessage, ChatSendResponse, ChatStreamEvent, ChatViewersResponse } from "./types/api";

let sseChat: EventSource | null = null;
let currentRoomId: string | null = null;
let viewersTimer: ReturnType<typeof setInterval> | null = null;

/** Ferme le flux SSE du chat et arrête le timer de spectateurs. */
export function destroyLiveChat(): void {
  if (sseChat) {
    sseChat.close();
    sseChat = null;
  }
  if (viewersTimer !== null) {
    clearInterval(viewersTimer);
    viewersTimer = null;
  }
  currentRoomId = null;
}

/**
 * Initialise le chat si la page contient le conteneur `#liveChat`.
 * Retourne une fonction de nettoyage (à appeler en quittant la page).
 */
export function initLiveChatPage(signal?: AbortSignal): () => void {
  const chatContainer: HTMLElement | null = byId("liveChat");
  if (chatContainer) {
    const movieId: string | undefined = chatContainer.dataset.movieId;
    if (movieId) initLiveChat(`movie_${movieId}`);
  }
  signal?.addEventListener("abort", destroyLiveChat, { once: true });
  return destroyLiveChat;
}

function initLiveChat(roomId: string): void {
  currentRoomId = roomId;

  const sendBtn: HTMLButtonElement | null = byId<HTMLButtonElement>("chatSendBtn");
  const chatInput: HTMLInputElement | HTMLTextAreaElement | null =
    byId<HTMLInputElement>("chatInput");
  if (!sendBtn || !chatInput) return;

  sendBtn.addEventListener("click", () => {
    void sendChatMessage(roomId, chatInput);
  });
  chatInput.addEventListener("keypress", (e: KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      void sendChatMessage(roomId, chatInput);
    }
  });

  connectChatSSE(roomId);

  // Update viewer count every 30s
  void updateViewerCount(roomId);
  if (viewersTimer !== null) clearInterval(viewersTimer);
  viewersTimer = setInterval(() => {
    void updateViewerCount(roomId);
  }, 30000);
}

export function getCurrentRoomId(): string | null {
  return currentRoomId;
}

function connectChatSSE(roomId: string): void {
  if (sseChat) sseChat.close();

  const evtSource: EventSource = new EventSource(apiUrl(`/api/chat/stream/${roomId}`), { withCredentials: true });
  sseChat = evtSource;

  evtSource.onmessage = (e: MessageEvent<string>) => {
    try {
      const parsed: unknown = JSON.parse(e.data);
      if (typeof parsed !== "object" || parsed === null) return;
      const data: ChatStreamEvent = parsed as ChatStreamEvent;

      switch (data.type) {
        case "history": {
          const messages: HTMLElement | null = byId("chatMessages");
          if (messages) {
            messages.innerHTML = "";
            data.messages.forEach((m: ChatMessage) => appendChatMessage(m));
          }
          return;
        }
        case "viewers":
          updateViewerDisplay(data.count);
          return;
        case "message":
          appendChatMessage(data);
          return;
        case "ping":
          return;
        default:
          return;
      }
    } catch {
      /* ignore */
    }
  };
}

function appendChatMessage(msg: ChatMessage): void {
  const messages: HTMLElement | null = byId("chatMessages");
  if (!messages) return;

  const userId: number | null = getAppConfig().userId;
  const isOwn: boolean = userId !== null && msg.user?.id === userId;
  const el: HTMLDivElement = document.createElement("div");
  el.className = `chat-message ${isOwn ? "own" : ""}`;

  const username: string = msg.user?.username || "?";
  const initial: string = (username[0] ?? "?").toUpperCase();

  el.innerHTML = `
    ${!isOwn ? `<div class="chat-avatar">${escapeHtml(initial)}</div>` : ""}
    <div class="chat-bubble" style="${isOwn ? "margin-left:auto;" : ""}">
      ${!isOwn ? `<div class="chat-user">${escapeHtml(msg.user?.username || "Anonyme")}${msg.user?.plan !== "free" ? ' <i class="fas fa-crown" style="color:var(--warning);font-size:var(--font-size-2xs);"></i>' : ""}</div>` : ""}
      <p>${escapeHtml(msg.text)}</p>
      <div class="chat-time">${escapeHtml(msg.time_str || "")}</div>
    </div>
  `;

  messages.appendChild(el);
  messages.scrollTop = messages.scrollHeight;
}

async function sendChatMessage(
  roomId: string,
  input: HTMLInputElement | HTMLTextAreaElement,
): Promise<void> {
  const text: string = input.value.trim();
  if (!text) return;

  if (!getAppConfig().isAuthenticated) {
    showToast("Connectez-vous pour participer au chat", "warning");
    return;
  }

  try {
    await api.post<ChatSendResponse>(`/api/chat/send/${roomId}`, { message: text });
    input.value = "";
  } catch (err) {
    showToast(errorMessage(err, "Erreur envoi"), "error");
  }
}

async function updateViewerCount(roomId: string): Promise<void> {
  try {
    const data: ChatViewersResponse = await api.get<ChatViewersResponse>(
      `/api/chat/viewers/${roomId}`,
    );
    updateViewerDisplay(data.count);
  } catch {
    /* ignore */
  }
}

function updateViewerDisplay(count: number): void {
  const el: HTMLElement | null = byId("viewerCount");
  if (el) el.textContent = `${count} spectateur${count > 1 ? "s" : ""}`;
}
