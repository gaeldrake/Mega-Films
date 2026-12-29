"use strict";
(() => {
  // frontend/src/api.ts
  function getCsrfToken() {
    return document.body?.dataset.csrfToken ?? "";
  }
  function errorMessage(error, fallback) {
    return error instanceof Error ? error.message : fallback;
  }
  async function request(url, options = {}) {
    const init2 = {
      method: options.method,
      body: options.body,
      headers: {
        "Content-Type": "application/json",
        "X-CSRFToken": getCsrfToken(),
        ...options.headers ?? {}
      },
      credentials: "same-origin"
    };
    try {
      const response = await fetch(url, init2);
      const data = await response.json();
      if (!response.ok) {
        const message = typeof data === "object" && data !== null && "message" in data ? String(data.message ?? "Erreur serveur") : "Erreur serveur";
        throw new Error(message);
      }
      return data;
    } catch (error) {
      console.error("API Error:", error);
      throw error;
    }
  }
  var api = {
    request,
    get(url) {
      return request(url);
    },
    post(url, body) {
      return request(url, {
        method: "POST",
        body: body === void 0 ? void 0 : JSON.stringify(body)
      });
    },
    put(url, body) {
      return request(url, { method: "PUT", body: JSON.stringify(body) });
    },
    del(url) {
      return request(url, { method: "DELETE" });
    }
  };

  // frontend/src/dom.ts
  function getAppConfig() {
    const dataset = document.body?.dataset;
    const rawUserId = dataset?.userId;
    const parsedUserId = rawUserId ? Number.parseInt(rawUserId, 10) : Number.NaN;
    return {
      isAuthenticated: dataset?.isAuthenticated === "true",
      isPremium: dataset?.isPremium === "true",
      userId: Number.isNaN(parsedUserId) ? null : parsedUserId,
      csrfToken: dataset?.csrfToken ?? "",
      stripeKey: dataset?.stripeKey ?? ""
    };
  }
  function byId(id) {
    return document.getElementById(id);
  }
  function escapeHtml(text) {
    if (text === null || text === void 0) return "";
    return String(text).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }
  function safeUrl(url) {
    const value = escapeHtml(url || "");
    return /^(https?:\/\/|\/|data:image\/|#)/i.test(value) ? value : "#";
  }

  // frontend/src/ui.ts
  var TOAST_ICONS = {
    success: "fa-check-circle",
    error: "fa-exclamation-circle",
    warning: "fa-exclamation-triangle",
    info: "fa-info-circle"
  };
  function showToast(message, type = "info") {
    let container = document.querySelector(".toast-container");
    if (!container) {
      container = document.createElement("div");
      container.className = "toast-container";
      document.body.appendChild(container);
    }
    const toast = document.createElement("div");
    toast.className = `toast ${type}`;
    const iconEl = document.createElement("i");
    iconEl.className = `fas ${TOAST_ICONS[type] || TOAST_ICONS.info}`;
    const msgEl = document.createElement("span");
    msgEl.textContent = message;
    toast.append(iconEl, msgEl);
    container.appendChild(toast);
    while (container.children.length > 5 && container.firstChild !== null) {
      container.removeChild(container.firstChild);
    }
    setTimeout(() => {
      toast.style.opacity = "0";
      toast.style.transform = "translateX(100px)";
      setTimeout(() => toast.remove(), 300);
    }, 4e3);
  }
  function showPremiumModal(type = "ce contenu") {
    const existing = document.querySelector(".modal-overlay");
    if (existing) existing.remove();
    const modal = document.createElement("div");
    modal.className = "modal-overlay";
    modal.innerHTML = `
    <div class="modal">
      <div class="modal-icon"><i class="fas fa-crown"></i></div>
      <h3>Contenu Premium</h3>
      <p>Le ${escapeHtml(type)} est r\xE9serv\xE9 aux membres Premium. Profitez de tous les contenus en illimit\xE9, en 4K et sans pub.</p>
      <div class="modal-actions">
        <button class="btn btn-outline btn-sm" data-modal-close type="button">Plus tard</button>
        <a href="/pricing" class="btn btn-primary btn-sm"><i class="fas fa-crown"></i> Passer Premium</a>
      </div>
    </div>
  `;
    document.body.appendChild(modal);
    const closeBtn = modal.querySelector("[data-modal-close]");
    closeBtn?.addEventListener("click", () => modal.remove());
    requestAnimationFrame(() => modal.classList.add("active"));
    modal.addEventListener("click", (e) => {
      if (e.target === modal) modal.remove();
    });
  }
  function initToastDismiss() {
    document.querySelectorAll(".toast-dismiss").forEach((btn) => {
      btn.addEventListener("click", () => {
        btn.closest(".toast")?.remove();
      });
    });
  }
  function initNavbarScroll() {
    const navbar = document.getElementById("navbar");
    if (!navbar) return;
    window.addEventListener(
      "scroll",
      () => {
        navbar.classList.toggle("scrolled", window.scrollY > 50);
      },
      { passive: true }
    );
  }
  function initMobileMenu() {
    const toggle = document.getElementById("mobileToggle");
    const navLinks = document.getElementById("navLinks");
    if (!toggle || !navLinks) return;
    toggle.addEventListener("click", () => {
      navLinks.classList.toggle("active");
      const icon = toggle.querySelector("i");
      if (icon) {
        icon.className = navLinks.classList.contains("active") ? "fas fa-times" : "fas fa-bars";
      }
    });
    navLinks.querySelectorAll("a:not(.nav-search a)").forEach((link) => {
      link.addEventListener("click", () => {
        navLinks.classList.remove("active");
        const icon = toggle.querySelector("i");
        if (icon) icon.className = "fas fa-bars";
      });
    });
  }
  function initScrollAnimations() {
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.style.animation = "fadeInUp 0.5s ease forwards";
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.08 }
    );
    document.querySelectorAll(".feature-card, .movie-card, .music-card, .pricing-card").forEach((el) => {
      el.style.opacity = "0";
      observer.observe(el);
    });
  }
  function initLazyLoad() {
    if (!("IntersectionObserver" in window)) return;
    const imgObserver = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            const img = entry.target;
            if (img.dataset.src) {
              img.src = img.dataset.src;
              img.removeAttribute("data-src");
            }
            imgObserver.unobserve(img);
          }
        });
      }
    );
    document.querySelectorAll("img[data-src]").forEach((img) => imgObserver.observe(img));
  }

  // frontend/src/account.ts
  async function subscribe(plan, btn) {
    if (!getAppConfig().isAuthenticated) {
      window.location.href = "/auth/login";
      return;
    }
    if (btn) {
      btn.disabled = true;
      btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Traitement...';
    }
    try {
      const data = await api.post(
        "/api/subscriptions/create-checkout",
        { plan }
      );
      if ("checkout_url" in data) {
        window.location.href = data.checkout_url;
      } else {
        showToast(data.message, "success");
        setTimeout(() => location.reload(), 1500);
      }
    } catch (error) {
      showToast(errorMessage(error, "Erreur serveur"), "error");
      if (btn) {
        btn.disabled = false;
        btn.innerHTML = `<i class="fas fa-crown"></i> Choisir ${escapeHtml(plan)}`;
      }
    }
  }
  async function cancelSubscription() {
    if (!confirm("\xCAtes-vous s\xFBr de vouloir annuler votre abonnement ?")) return;
    try {
      const data = await api.post(
        "/api/subscriptions/cancel"
      );
      showToast(data.message, "success");
      setTimeout(() => location.reload(), 2e3);
    } catch (error) {
      showToast(errorMessage(error, "Erreur serveur"), "error");
    }
  }
  function initLogout() {
    const logoutBtn = byId("logoutBtn");
    if (!logoutBtn) return;
    logoutBtn.addEventListener("click", async () => {
      try {
        await api.post("/auth/api/logout");
        showToast("\u{1F44B} \xC0 bient\xF4t !", "success");
        setTimeout(() => {
          window.location.href = "/";
        }, 1e3);
      } catch {
        window.location.href = "/";
      }
    });
  }
  function initPricingPage() {
    document.querySelectorAll(".faq-toggle").forEach((btn) => {
      btn.addEventListener("click", () => {
        const item = btn.parentElement;
        if (!item) return;
        const content = item.querySelector(".faq-content");
        const icon = btn.querySelector(".fa-chevron-down");
        if (!content || !icon) return;
        const isOpen = content.style.maxHeight !== "" && content.style.maxHeight !== "0px";
        document.querySelectorAll(".faq-content").forEach((c) => {
          c.style.maxHeight = "0";
        });
        document.querySelectorAll(".faq-toggle .fa-chevron-down").forEach((i) => {
          i.style.transform = "rotate(0deg)";
        });
        if (!isOpen) {
          content.style.maxHeight = `${content.scrollHeight}px`;
          icon.style.transform = "rotate(180deg)";
        }
      });
    });
    byId("cancelSubscriptionBtn")?.addEventListener("click", () => {
      void cancelSubscription();
    });
    document.querySelectorAll("[data-plan]").forEach((btn) => {
      btn.addEventListener("click", () => {
        void subscribe(btn.dataset.plan ?? "", btn);
      });
    });
  }

  // frontend/src/chat.ts
  var sseChat = null;
  var currentRoomId = null;
  function initLiveChatPage() {
    const chatContainer = byId("liveChat");
    if (chatContainer) {
      const movieId = chatContainer.dataset.movieId;
      if (movieId) initLiveChat(`movie_${movieId}`);
    }
  }
  function initLiveChat(roomId) {
    currentRoomId = roomId;
    const sendBtn = byId("chatSendBtn");
    const chatInput = byId("chatInput");
    if (!sendBtn || !chatInput) return;
    sendBtn.addEventListener("click", () => {
      void sendChatMessage(roomId, chatInput);
    });
    chatInput.addEventListener("keypress", (e) => {
      if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        void sendChatMessage(roomId, chatInput);
      }
    });
    connectChatSSE(roomId);
    void updateViewerCount(roomId);
    setInterval(() => {
      void updateViewerCount(roomId);
    }, 3e4);
  }
  function connectChatSSE(roomId) {
    if (sseChat) sseChat.close();
    const evtSource = new EventSource(`/api/chat/stream/${roomId}`);
    sseChat = evtSource;
    evtSource.onmessage = (e) => {
      try {
        const parsed = JSON.parse(e.data);
        if (typeof parsed !== "object" || parsed === null) return;
        const data = parsed;
        switch (data.type) {
          case "history": {
            const messages = byId("chatMessages");
            if (messages) {
              messages.innerHTML = "";
              data.messages.forEach((m) => appendChatMessage(m));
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
      }
    };
  }
  function appendChatMessage(msg) {
    const messages = byId("chatMessages");
    if (!messages) return;
    const userId = getAppConfig().userId;
    const isOwn = userId !== null && msg.user?.id === userId;
    const el = document.createElement("div");
    el.className = `chat-message ${isOwn ? "own" : ""}`;
    const username = msg.user?.username || "?";
    const initial = (username[0] ?? "?").toUpperCase();
    el.innerHTML = `
    ${!isOwn ? `<div class="chat-avatar">${escapeHtml(initial)}</div>` : ""}
    <div class="chat-bubble" style="${isOwn ? "margin-left:auto;" : ""}">
      ${!isOwn ? `<div class="chat-user">${escapeHtml(msg.user?.username || "Anonyme")}${msg.user?.plan !== "free" ? ' <i class="fas fa-crown" style="color:var(--warning);font-size:0.6rem;"></i>' : ""}</div>` : ""}
      <p>${escapeHtml(msg.text)}</p>
      <div class="chat-time">${escapeHtml(msg.time_str || "")}</div>
    </div>
  `;
    messages.appendChild(el);
    messages.scrollTop = messages.scrollHeight;
  }
  async function sendChatMessage(roomId, input) {
    const text = input.value.trim();
    if (!text) return;
    if (!getAppConfig().isAuthenticated) {
      showToast("Connectez-vous pour participer au chat", "warning");
      return;
    }
    try {
      await api.post(`/api/chat/send/${roomId}`, { message: text });
      input.value = "";
    } catch (err) {
      showToast(errorMessage(err, "Erreur envoi"), "error");
    }
  }
  async function updateViewerCount(roomId) {
    try {
      const data = await api.get(
        `/api/chat/viewers/${roomId}`
      );
      updateViewerDisplay(data.count);
    } catch {
    }
  }
  function updateViewerDisplay(count) {
    const el = byId("viewerCount");
    if (el) el.textContent = `${count} spectateur${count > 1 ? "s" : ""}`;
  }

  // frontend/src/login.ts
  var FORM_BY_TAB = {
    login: "loginForm",
    signup: "signupForm",
    forgot: "forgotForm"
  };
  function switchTab(tab) {
    document.querySelectorAll(".auth-tab").forEach((t) => t.classList.remove("active"));
    document.querySelector(`.auth-tab[data-tab="${tab}"]`)?.classList.add("active");
    document.querySelectorAll(".auth-form").forEach((f) => {
      f.style.display = "none";
    });
    const formId = FORM_BY_TAB[tab];
    const form = formId ? byId(formId) : null;
    if (form) form.style.display = "block";
    const extras = ["authDivider", "socialAuth", "authFooter"];
    extras.forEach((id) => {
      const el = byId(id);
      if (el) el.style.display = tab === "forgot" ? "none" : "";
    });
  }
  function socialLogin(provider) {
    showToast(`Connexion ${provider}... (bient\xF4t disponible)`, "info");
  }
  function inputValue(id) {
    return byId(id)?.value ?? "";
  }
  function initLoginPage() {
    if (!byId("loginForm")) return;
    document.querySelectorAll(".auth-tab").forEach((btn) => {
      btn.addEventListener("click", () => switchTab(btn.dataset.tab ?? ""));
    });
    document.querySelectorAll("[data-open-forgot]").forEach((link) => {
      link.addEventListener("click", () => switchTab("forgot"));
    });
    document.querySelectorAll("[data-provider]").forEach((btn) => {
      btn.addEventListener("click", () => socialLogin(btn.dataset.provider ?? ""));
    });
    byId("loginForm")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const btn = byId("loginBtn");
      if (btn) {
        btn.disabled = true;
        btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Connexion...';
      }
      try {
        const data = await api.post("/auth/api/login", {
          email: inputValue("loginEmail"),
          password: inputValue("loginPassword"),
          remember: byId("rememberMe")?.checked ?? false
        });
        showToast("\u2705 " + data.message, "success");
        setTimeout(() => {
          window.location.href = "/";
        }, 1e3);
      } catch (error) {
        showToast(errorMessage(error, "Erreur serveur"), "error");
        if (btn) {
          btn.disabled = false;
          btn.innerHTML = '<i class="fas fa-sign-in-alt"></i> Se connecter';
        }
      }
    });
    byId("signupForm")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const btn = byId("signupBtn");
      if (btn) {
        btn.disabled = true;
        btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Inscription...';
      }
      try {
        const data = await api.post("/auth/api/register", {
          username: inputValue("signupName"),
          email: inputValue("signupEmail"),
          password: inputValue("signupPassword")
        });
        showToast("\u2705 " + data.message, "success");
        setTimeout(() => {
          window.location.href = "/";
        }, 1500);
      } catch (error) {
        showToast(errorMessage(error, "Erreur serveur"), "error");
        if (btn) {
          btn.disabled = false;
          btn.innerHTML = '<i class="fas fa-user-plus"></i> Cr\xE9er mon compte';
        }
      }
    });
    byId("forgotForm")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      try {
        const data = await api.post(
          "/auth/api/forgot-password",
          { email: inputValue("forgotEmail") }
        );
        showToast("\u{1F4E7} " + data.message, "success");
      } catch (error) {
        showToast(errorMessage(error, "Erreur serveur"), "error");
      }
    });
    byId("signupPassword")?.addEventListener("input", (e) => {
      const password = e.target.value;
      const el = byId("passwordStrength");
      if (!el) return;
      let strength = 0;
      if (password.length >= 8) strength++;
      if (/[A-Z]/.test(password)) strength++;
      if (/[a-z]/.test(password)) strength++;
      if (/[0-9]/.test(password)) strength++;
      if (/[^A-Za-z0-9]/.test(password)) strength++;
      const colors = [
        "var(--danger)",
        "var(--danger)",
        "var(--warning)",
        "var(--success)",
        "var(--accent)"
      ];
      const labels = ["Tr\xE8s faible", "Faible", "Moyen", "Fort", "Excellent"];
      const pct = strength / 5 * 100;
      if (password.length > 0) {
        el.innerHTML = `
            <div style="height:4px;background:var(--border);border-radius:2px;overflow:hidden;">
                <div style="height:100%;width:${pct}%;background:${colors[strength - 1] || colors[0]};transition:all 0.3s;border-radius:2px;"></div>
            </div>
            <span style="font-size:0.75rem;color:${colors[strength - 1] || colors[0]};margin-top:4px;display:block;">${labels[strength - 1] || labels[0]}</span>
        `;
      } else {
        el.innerHTML = "";
      }
    });
  }

  // frontend/src/music.ts
  var isPlaying = false;
  var currentTrack = null;
  var audio = new Audio();
  function hasCurrentTrack() {
    return currentTrack !== null;
  }
  function togglePlayback() {
    if (!currentTrack) return false;
    isPlaying = !isPlaying;
    const icon = document.querySelector("#miniPlayPause i");
    if (icon) icon.className = isPlaying ? "fas fa-pause" : "fas fa-play";
    return true;
  }
  function initMusicCards() {
    document.querySelectorAll(".music-card").forEach(bindMusicCard);
  }
  function bindMusicCard(card) {
    card.addEventListener("click", (e) => {
      if (e.target instanceof Element && e.target.closest(".download-btn")) return;
      const track = {
        id: card.dataset.trackId,
        title: card.dataset.title,
        artist: card.dataset.artist,
        cover: card.dataset.cover
      };
      if (track.id) void playTrack(track);
    });
  }
  async function playTrack(track) {
    currentTrack = track;
    isPlaying = true;
    try {
      await api.post(`/api/music/tracks/${track.id}/play`);
    } catch {
    }
    updateMiniPlayer();
    showToast(`\u{1F3B5} ${track.title} \u2014 ${track.artist}`, "success");
  }
  function initMiniPlayer() {
    const player = byId("miniPlayer");
    if (!player) return;
    byId("miniPlayerClose")?.addEventListener("click", () => {
      player.style.display = "none";
      isPlaying = false;
      currentTrack = null;
      audio.pause();
    });
    byId("miniPlayPause")?.addEventListener("click", () => {
      togglePlayback();
    });
    const volumeInput = byId("miniVolume");
    volumeInput?.addEventListener("input", () => {
      audio.volume = Number(volumeInput.value) / 100;
    });
    let progress = 0;
    setInterval(() => {
      if (isPlaying) {
        progress = (progress + 0.2) % 100;
        const fill = byId("miniProgress");
        if (fill) fill.style.width = progress + "%";
      }
    }, 1e3);
  }
  function updateMiniPlayer() {
    const player = byId("miniPlayer");
    if (!player || !currentTrack) return;
    player.style.display = "flex";
    const img = byId("miniPlayerImg");
    const title = byId("miniPlayerTitle");
    const artist = byId("miniPlayerArtist");
    const btn = document.querySelector("#miniPlayPause i");
    if (img) img.src = currentTrack.cover || "";
    if (title) title.textContent = currentTrack.title ?? "";
    if (artist) artist.textContent = currentTrack.artist ?? "";
    if (btn) btn.className = "fas fa-pause";
  }
  function initDownloadButtons() {
    document.querySelectorAll(".download-btn").forEach(bindDownloadBtn);
  }
  function bindDownloadBtn(btn) {
    btn.addEventListener("click", async (e) => {
      e.stopPropagation();
      const trackId = btn.dataset.trackId;
      const config = getAppConfig();
      if (!config.isAuthenticated) {
        showToast("Connectez-vous pour t\xE9l\xE9charger", "warning");
        return;
      }
      if (!config.isPremium) {
        showPremiumModal("t\xE9l\xE9chargement");
        return;
      }
      try {
        const data = await api.get(
          `/api/music/tracks/${trackId}/download`
        );
        showToast("\u{1F4E5} T\xE9l\xE9chargement en cours...", "success");
        const a = document.createElement("a");
        a.href = data.download_url;
        a.download = data.filename;
        a.click();
      } catch (error) {
        showToast(errorMessage(error, "Erreur serveur"), "error");
      }
    });
  }
  function trackCard(t) {
    const cover = safeUrl(t.cover || `https://picsum.photos/seed/t${encodeURIComponent(t.id)}/400/400`);
    return `
    <div class="music-card" style="min-width:160px;width:160px;" data-track-id="${escapeHtml(t.id)}" data-title="${escapeHtml(t.title)}" data-artist="${escapeHtml(t.artist?.name || "")}" data-cover="${escapeHtml(t.cover || "")}">
      <div class="music-cover">
        <img src="${cover}" alt="${escapeHtml(t.title)}" loading="lazy">
        <div class="play-overlay"><div class="music-play-btn"><i class="fas fa-play"></i></div></div>
      </div>
      <h3>${escapeHtml(t.title)}</h3>
      <p class="artist">${escapeHtml(t.artist?.name || "Inconnu")}</p>
    </div>
  `;
  }
  function initMusicPage() {
    document.querySelectorAll(".track-row").forEach((row) => {
      row.addEventListener("click", () => {
        void playTrack({
          id: row.dataset.trackId,
          title: row.dataset.title,
          artist: row.dataset.artist,
          cover: row.dataset.cover
        });
      });
      row.addEventListener("mouseover", () => {
        row.style.background = "rgba(108,92,231,0.05)";
      });
      row.addEventListener("mouseout", () => {
        row.style.background = "transparent";
      });
    });
    document.querySelectorAll("[data-artist-id]").forEach((el) => {
      el.addEventListener("click", () => {
        window.location.href = `/music?artist=${el.dataset.artistId ?? ""}`;
      });
    });
  }

  // frontend/src/notifications.ts
  var notifCount = 0;
  var sseNotif = null;
  function initNotifications() {
    if (!getAppConfig().isAuthenticated) return;
    const navActions = document.querySelector(".nav-actions");
    if (!navActions) return;
    const wrapper = document.createElement("div");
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
        <div style="padding:32px;text-align:center;color:var(--text-muted);">
          <i class="fas fa-spinner fa-spin"></i>
        </div>
      </div>
    </div>
  `;
    const themeBtn = document.getElementById("themeToggle");
    if (themeBtn) {
      navActions.insertBefore(wrapper, themeBtn.nextSibling);
    } else {
      navActions.insertBefore(wrapper, navActions.firstChild);
    }
    byId("notifBtn")?.addEventListener("click", (e) => {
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
  function closeNotificationDropdown() {
    byId("notifDropdown")?.classList.remove("active");
  }
  function toggleNotifDropdown() {
    const dropdown = byId("notifDropdown");
    if (!dropdown) return;
    dropdown.classList.toggle("active");
    if (dropdown.classList.contains("active")) void loadNotifications();
  }
  async function loadNotifications() {
    try {
      const data = await api.get("/api/notifications/");
      renderNotifications(data.data, data.unread_count);
    } catch {
    }
  }
  function renderNotifications(notifications, unreadCount) {
    const list = byId("notifList");
    const badge = byId("notifBadge");
    if (!list) return;
    notifCount = unreadCount;
    if (badge) {
      badge.textContent = String(unreadCount);
      badge.style.display = unreadCount > 0 ? "flex" : "none";
    }
    if (!notifications.length) {
      list.innerHTML = '<div style="padding:32px;text-align:center;color:var(--text-muted);"><i class="fas fa-bell-slash" style="font-size:1.5rem;margin-bottom:8px;display:block;"></i>Aucune notification</div>';
      return;
    }
    list.innerHTML = notifications.map(
      (n) => `
    <div class="notif-item ${n.is_read ? "" : "unread"}" data-notif-id="${escapeHtml(n.id)}" data-notif-link="${safeUrl(n.link)}">
      <div class="notif-icon ${escapeHtml(n.type)}"><i class="fas ${escapeHtml(n.icon)}"></i></div>
      <div class="notif-content" style="flex:1;min-width:0;">
        <p><strong>${escapeHtml(n.title)}</strong><br>${escapeHtml(n.message)}</p>
        <span>${escapeHtml(n.time_ago)}</span>
      </div>
    </div>
  `
    ).join("");
    list.querySelectorAll(".notif-item").forEach((el) => {
      el.addEventListener("click", () => {
        handleNotifClick(el.dataset.notifLink, el.dataset.notifId);
      });
    });
  }
  function handleNotifClick(link, id) {
    void api.post(`/api/notifications/${id}/read`).catch(() => void 0);
    closeNotificationDropdown();
    if (link) window.location.href = link;
  }
  async function markAllRead() {
    await api.post("/api/notifications/mark-read").catch(() => void 0);
    const badge = byId("notifBadge");
    if (badge) badge.style.display = "none";
    document.querySelectorAll(".notif-item.unread").forEach((el) => el.classList.remove("unread"));
    showToast("Toutes les notifications sont lues", "success");
  }
  function connectNotificationSSE() {
    if (sseNotif) sseNotif.close();
    const evtSource = new EventSource("/api/notifications/stream");
    sseNotif = evtSource;
    evtSource.onmessage = (e) => {
      try {
        const parsed = JSON.parse(e.data);
        if (typeof parsed !== "object" || parsed === null) return;
        const data = parsed;
        if (data.type === "ping" || data.type === "connected") return;
        notifCount++;
        const badge = byId("notifBadge");
        if (badge) {
          badge.textContent = String(notifCount);
          badge.style.display = "flex";
          badge.style.animation = "none";
          requestAnimationFrame(() => {
            badge.style.animation = "pulse 2s infinite";
          });
        }
        showToast(`\u{1F514} ${data.title || "Nouvelle notification"}`, "info");
      } catch {
      }
    };
    evtSource.onerror = () => {
      evtSource.close();
      sseNotif = null;
      fetch("/api/notifications/", { credentials: "same-origin" }).then((r) => {
        if (r.ok) setTimeout(connectNotificationSSE, 5e3);
      }).catch(() => {
        setTimeout(connectNotificationSSE, 1e4);
      });
    };
  }

  // frontend/src/player.ts
  var selectedRating = 0;
  async function toggleWatchlist(movieId, btn) {
    if (!getAppConfig().isAuthenticated) {
      showToast("Connectez-vous pour ajouter \xE0 votre liste", "warning");
      return;
    }
    try {
      const data = await api.post(
        `/api/movies/${movieId}/watchlist`
      );
      showToast(data.message, "success");
      if (btn) {
        btn.innerHTML = data.in_watchlist ? '<i class="fas fa-check"></i> Dans la liste' : '<i class="fas fa-plus"></i> Ma Liste';
      }
    } catch (error) {
      showToast(errorMessage(error, "Erreur serveur"), "error");
    }
  }
  async function submitReview(movieId, rating, comment) {
    try {
      await api.post(`/api/movies/${movieId}/reviews`, { rating, comment });
      showToast("Avis enregistr\xE9 !", "success");
      location.reload();
    } catch (error) {
      showToast(errorMessage(error, "Erreur serveur"), "error");
    }
  }
  function selectRating(value) {
    selectedRating = value;
    const hidden = byId("reviewRating");
    if (hidden) hidden.value = String(value);
    document.querySelectorAll(".rating-star").forEach((btn) => {
      const r = Number.parseInt(btn.dataset.rating ?? "0", 10);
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
  function handleReviewSubmit(e) {
    e.preventDefault();
    const form = e.currentTarget;
    const ratingInput = byId("reviewRating");
    const commentInput = byId("reviewComment");
    const rating = ratingInput?.value ?? "";
    const comment = commentInput?.value ?? "";
    if (!rating) {
      showToast("S\xE9lectionnez une note", "warning");
      return;
    }
    void submitReview(form.dataset.movieId ?? "", Number.parseFloat(rating), comment);
  }
  function shareMovie(btn) {
    const url = window.location.href;
    const title = btn.dataset.movieTitle ?? "";
    if (navigator.share) {
      void navigator.share({ title, url });
    } else {
      void navigator.clipboard.writeText(url).then(() => showToast("\u{1F517} Lien copi\xE9 !", "success"));
    }
  }
  function likeMovie(btn) {
    btn.style.borderColor = "var(--accent)";
    btn.style.color = "var(--accent)";
    showToast("\u{1F44D} Merci pour votre like !", "success");
  }
  function downloadMovie() {
    showToast("\u{1F4E5} T\xE9l\xE9chargement lanc\xE9...", "success");
  }
  function initVideoQualitySelector() {
    const container = byId("qualitySelector");
    if (!container) return;
    container.querySelectorAll(".quality-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        container.querySelectorAll(".quality-btn").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        const quality = btn.dataset.quality;
        showToast(`Qualit\xE9 ${quality} s\xE9lectionn\xE9e`, "info");
      });
    });
  }
  function initPlayerPage() {
    const watchlistBtn = byId("watchlistBtn");
    watchlistBtn?.addEventListener("click", () => {
      void toggleWatchlist(watchlistBtn.dataset.movieId ?? "", watchlistBtn);
    });
    const downloadBtn = byId("downloadMovieBtn");
    downloadBtn?.addEventListener("click", () => {
      if (downloadBtn.dataset.premiumDownload === "true") {
        downloadMovie();
      } else {
        showPremiumModal("t\xE9l\xE9chargement");
      }
    });
    const shareBtn = byId("shareMovieBtn");
    shareBtn?.addEventListener("click", () => shareMovie(shareBtn));
    const likeBtn = byId("likeBtn");
    likeBtn?.addEventListener("click", () => likeMovie(likeBtn));
    byId("playVideoBtn")?.addEventListener("click", () => {
      showToast("\u{1F3AC} Lecture en cours... (D\xE9mo)", "success");
    });
    document.querySelectorAll(".rating-star").forEach((btn) => {
      btn.addEventListener("click", () => {
        selectRating(Number.parseInt(btn.dataset.rating ?? "0", 10));
      });
    });
    const reviewForm = byId("reviewForm");
    reviewForm?.addEventListener("submit", handleReviewSubmit);
    const commentInput = byId("reviewComment");
    commentInput?.addEventListener("focus", () => {
      commentInput.style.borderColor = "var(--primary)";
    });
    commentInput?.addEventListener("blur", () => {
      commentInput.style.borderColor = "var(--border)";
    });
    document.querySelectorAll(".episode-row").forEach((row) => {
      row.addEventListener("mouseover", () => {
        row.style.background = "rgba(124,92,252,0.05)";
      });
      row.addEventListener("mouseout", () => {
        row.style.background = "transparent";
      });
    });
    const video = byId("videoPlayer");
    if (video) {
      const movieId = video.dataset.movieId ?? "";
      let lastReport = 0;
      video.addEventListener("timeupdate", () => {
        if (video.duration) {
          const progress = video.currentTime / video.duration * 100;
          if (progress - lastReport >= 5) {
            lastReport = progress;
            void fetch(`/api/movies/${movieId}/progress`, {
              method: "POST",
              headers: { "Content-Type": "application/json", "X-CSRFToken": getCsrfToken() },
              body: JSON.stringify({ progress })
            }).catch(() => void 0);
          }
        }
      });
    }
  }

  // frontend/src/profile.ts
  function showProfileTab(tabName, btn) {
    document.querySelectorAll(".profile-tab").forEach((t) => {
      t.style.display = "none";
    });
    document.querySelectorAll(".tabs .tab").forEach((t) => t.classList.remove("active"));
    const panel = byId(`tab-${tabName}`);
    if (panel) panel.style.display = "block";
    btn.classList.add("active");
  }
  function inputValue2(id) {
    const el = byId(id);
    return el?.value ?? "";
  }
  async function uploadAvatar(input) {
    const file = input.files?.[0];
    if (!file) return;
    const formData = new FormData();
    formData.append("avatar", file);
    try {
      const response = await fetch("/api/users/profile", {
        method: "PUT",
        headers: { "X-CSRFToken": getCsrfToken() },
        body: formData,
        credentials: "same-origin"
      });
      const data = await response.json();
      if (response.ok) {
        showToast("Avatar mis \xE0 jour !", "success");
        setTimeout(() => location.reload(), 1e3);
      } else {
        throw new Error(data.message);
      }
    } catch (error) {
      showToast(errorMessage(error, "Erreur serveur"), "error");
    }
  }
  function confirmDeleteAccount() {
    if (confirm("\u26A0\uFE0F Cette action est irr\xE9versible. Supprimer votre compte ?")) {
      showToast("Fonctionnalit\xE9 bient\xF4t disponible", "info");
    }
  }
  function initProfilePage() {
    document.querySelectorAll("[data-profile-tab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        showProfileTab(btn.dataset.profileTab ?? "", btn);
      });
    });
    byId("profileForm")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      try {
        const data = await api.put(
          "/api/users/profile",
          {
            username: inputValue2("editUsername"),
            email: inputValue2("editEmail"),
            bio: inputValue2("editBio")
          }
        );
        showToast("\u2705 " + data.message, "success");
      } catch (error) {
        showToast(errorMessage(error, "Erreur serveur"), "error");
      }
    });
    const passwordForm = byId("passwordForm");
    passwordForm?.addEventListener("submit", async (e) => {
      e.preventDefault();
      try {
        const data = await api.post(
          "/api/users/change-password",
          {
            current_password: inputValue2("currentPassword"),
            new_password: inputValue2("newPassword")
          }
        );
        showToast("\u2705 " + data.message, "success");
        passwordForm.reset();
      } catch (error) {
        showToast(errorMessage(error, "Erreur serveur"), "error");
      }
    });
    const avatarInput = byId("avatarUpload");
    avatarInput?.addEventListener("change", () => {
      void uploadAvatar(avatarInput);
    });
    byId("deleteAccountBtn")?.addEventListener("click", confirmDeleteAccount);
  }

  // frontend/src/recommendations.ts
  async function loadRecommendations() {
    const container = byId("recommendationsSection");
    if (!container) return;
    try {
      const data = await api.get("/api/recommendations/for-you");
      renderRecommendations(container, data.data);
    } catch {
    }
  }
  function renderRecommendations(container, data) {
    if (!data?.movies?.length && !data?.tracks?.length) return;
    const reasons = (data.reasons || []).map(
      (r) => `<span class="recommendation-row"><i class="fas ${escapeHtml(r.icon)}"></i> ${escapeHtml(r.text)}</span>`
    ).join("");
    container.innerHTML = `
    <div class="section-header-row">
      <div>
        <h2 style="display:flex;align-items:center;gap:10px;">
          <i class="fas fa-magic" style="color:var(--primary);"></i> Pour vous
        </h2>
        <div style="display:flex;gap:16px;flex-wrap:wrap;margin-top:6px;">${reasons}</div>
      </div>
    </div>
    ${data.movies?.length ? `
      <h3 style="margin-bottom:16px;font-size:1rem;color:var(--text-secondary);">Films recommand\xE9s</h3>
      <div class="content-slider">${data.movies.map(movieCard).join("")}</div>
    ` : ""}
    ${data.tracks?.length ? `
      <h3 style="margin:24px 0 16px;font-size:1rem;color:var(--text-secondary);">Musique recommand\xE9e</h3>
      <div class="content-slider" style="gap:16px;">${data.tracks.map(trackCard).join("")}</div>
    ` : ""}
  `;
    container.querySelectorAll(".music-card").forEach((card) => {
      card.addEventListener("click", () => {
        void playTrack({
          id: card.dataset.trackId,
          title: card.dataset.title,
          artist: card.dataset.artist,
          cover: card.dataset.cover
        });
      });
    });
    bindMovieCards(container);
  }
  function movieCard(m) {
    const poster = safeUrl(m.poster || `https://picsum.photos/seed/${encodeURIComponent(m.id)}/400/600`);
    return `
    <div class="movie-card" data-movie-slug="${escapeHtml(m.slug || "")}">
      <div class="movie-poster">
        <img src="${poster}" alt="${escapeHtml(m.title)}" loading="lazy">
        <div class="overlay"><div class="play-overlay-btn"><i class="fas fa-play"></i></div></div>
        <div class="movie-badges">
          <span class="badge badge-${m.access_type === "premium" ? "premium" : "free"}">${m.access_type === "premium" ? '<i class="fas fa-crown"></i> Premium' : "Gratuit"}</span>
        </div>
        <div class="movie-quality"><span class="badge badge-hd">${escapeHtml(m.quality)}</span></div>
      </div>
      <div class="movie-info">
        <h3>${escapeHtml(m.title)}</h3>
        <div class="movie-meta">
          <span class="rating"><i class="fas fa-star"></i> ${escapeHtml(m.rating)}</span>
          <span>${escapeHtml(m.year)}</span>
        </div>
      </div>
    </div>
  `;
  }
  function bindMovieCards(scope = document) {
    scope.querySelectorAll("[data-movie-slug]").forEach((card) => {
      card.addEventListener("click", () => {
        window.location.href = `/movie/${encodeURIComponent(card.dataset.movieSlug ?? "")}`;
      });
    });
  }

  // frontend/src/search.ts
  function initSearch() {
    const input = byId("searchInput");
    const dropdown = byId("searchDropdown");
    if (!input) return;
    let debounceTimer;
    input.addEventListener("input", () => {
      if (debounceTimer !== void 0) clearTimeout(debounceTimer);
      const query = input.value.trim();
      if (query.length < 2) {
        if (dropdown) dropdown.style.display = "none";
        return;
      }
      debounceTimer = setTimeout(() => {
        void fetchSuggestions(query, dropdown);
      }, 300);
    });
    document.addEventListener("click", (e) => {
      if (dropdown && e.target instanceof Element && !e.target.closest(".nav-search")) {
        dropdown.style.display = "none";
      }
    });
    input.addEventListener("keypress", (e) => {
      if (e.key === "Enter") {
        const q = input.value.trim();
        if (q) window.location.href = `/movies?search=${encodeURIComponent(q)}`;
      }
    });
  }
  async function fetchSuggestions(query, dropdown) {
    try {
      const data = await api.get(
        `/api/search/suggestions?q=${encodeURIComponent(query)}`
      );
      if (!dropdown || !data.data.length) {
        if (dropdown) dropdown.style.display = "none";
        return;
      }
      dropdown.innerHTML = data.data.map(
        (item) => `
      <a href="${safeUrl(item.url)}" style="display:flex;align-items:center;gap:12px;padding:10px 16px;border-bottom:1px solid var(--border);transition:var(--transition);">
        <img src="${safeUrl(item.image)}" style="width:40px;height:40px;border-radius:6px;object-fit:cover;background:var(--bg-elevated);">
        <div style="flex:1;min-width:0;">
          <div style="font-weight:600;font-size:0.9rem;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escapeHtml(item.title)}</div>
          <div style="font-size:0.75rem;color:var(--text-muted);">${escapeHtml(item.subtitle)}</div>
        </div>
        <span class="badge badge-${item.type === "movie" ? "hd" : "premium"}" style="font-size:0.6rem;">${escapeHtml(item.type)}</span>
      </a>
    `
      ).join("");
      dropdown.querySelectorAll("a").forEach((anchor) => {
        anchor.addEventListener("mouseover", () => {
          anchor.style.background = "rgba(124,92,252,0.06)";
        });
        anchor.addEventListener("mouseout", () => {
          anchor.style.background = "transparent";
        });
        const img = anchor.querySelector("img");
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
        boxShadow: "var(--shadow)"
      });
    } catch {
    }
  }
  function applyTypeFilter(type) {
    const params = new URLSearchParams(window.location.search);
    if (type) params.set("type", type);
    else params.delete("type");
    params.delete("page");
    window.location.search = params.toString();
  }
  function applySortFilter(sort) {
    const params = new URLSearchParams(window.location.search);
    params.set("sort", sort);
    params.delete("page");
    window.location.search = params.toString();
  }
  function initMoviesFilters() {
    const typeFilter = byId("typeFilter");
    typeFilter?.addEventListener("change", () => applyTypeFilter(typeFilter.value));
    const sortFilter = byId("sortFilter");
    sortFilter?.addEventListener("change", () => applySortFilter(sortFilter.value));
  }

  // frontend/src/theme.ts
  var currentTheme = localStorage.getItem("sv_theme") || "dark";
  function applyTheme(theme) {
    document.documentElement.setAttribute("data-theme", theme);
    currentTheme = theme;
    localStorage.setItem("sv_theme", theme);
    const icon = document.querySelector("#themeToggle i");
    if (icon) {
      icon.className = theme === "dark" ? "fas fa-sun" : "fas fa-moon";
    }
  }
  function initTheme() {
    applyTheme(currentTheme);
  }
  function flipTheme(notify) {
    const next = currentTheme === "dark" ? "light" : "dark";
    applyTheme(next);
    if (notify) {
      showToast(next === "dark" ? "\u{1F319} Mode sombre activ\xE9" : "\u2600\uFE0F Mode clair activ\xE9", "info");
    }
  }
  function initThemeToggle() {
    const navActions = document.querySelector(".nav-actions");
    if (!navActions) return;
    const btn = document.createElement("button");
    btn.id = "themeToggle";
    btn.className = "theme-toggle";
    btn.title = "Changer le th\xE8me";
    btn.innerHTML = `<i class="fas fa-${currentTheme === "dark" ? "sun" : "moon"}"></i>`;
    btn.addEventListener("click", () => flipTheme(true));
    navActions.insertBefore(btn, navActions.firstChild);
  }

  // frontend/src/app.ts
  function initKeyboardShortcuts() {
    document.addEventListener("keydown", (e) => {
      const active = document.activeElement;
      const tag = active?.tagName ?? "";
      if (["INPUT", "TEXTAREA", "SELECT"].includes(tag)) return;
      if (e.code === "Space" && hasCurrentTrack()) {
        e.preventDefault();
        togglePlayback();
      }
      if (e.code === "Escape") {
        document.querySelector(".modal-overlay")?.remove();
        closeNotificationDropdown();
      }
      if (e.ctrlKey && e.code === "KeyK") {
        e.preventDefault();
        const searchInput = byId("searchInput");
        if (searchInput) {
          searchInput.focus();
          searchInput.select();
        }
      }
      if (e.code === "KeyD" && e.altKey) {
        flipTheme(false);
      }
    });
  }
  function init() {
    initTheme();
    initNavbarScroll();
    initMobileMenu();
    initSearch();
    initMiniPlayer();
    initMusicCards();
    initDownloadButtons();
    initLogout();
    initScrollAnimations();
    initThemeToggle();
    initNotifications();
    initKeyboardShortcuts();
    initVideoQualitySelector();
    initLazyLoad();
    initToastDismiss();
    bindMovieCards();
    initLoginPage();
    initPlayerPage();
    initProfilePage();
    if (document.body?.dataset.moviesStatic !== "true") {
      initMoviesFilters();
    }
    initMusicPage();
    initPricingPage();
    if (getAppConfig().isAuthenticated) {
      connectNotificationSSE();
      void loadRecommendations();
    }
    initLiveChatPage();
  }
  document.addEventListener("DOMContentLoaded", init);
  console.log("%c\u{1F3AC} StreamVault v2.0", "font-size:20px;font-weight:800;color:#7c5cfc;");
  console.log("%c\u2328\uFE0F  Ctrl+K = Recherche | Alt+D = Th\xE8me | Espace = Play/Pause", "color:#6060a0;font-size:12px;");
})();
