// =============================================
// STREAMVAULT - ENHANCED FRONTEND v2.0
// Dark/Light Mode + Notifications + Chat + AI Recs
// =============================================

const API = {
  async request(url, options = {}) {
    const defaults = {
      headers: {
        'Content-Type': 'application/json',
        'X-CSRFToken': APP_CONFIG?.csrfToken || '',
      },
      credentials: 'same-origin',
    };
    const config = { ...defaults, ...options };
    if (options.headers) config.headers = { ...defaults.headers, ...options.headers };
    try {
      const response = await fetch(url, config);
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || 'Erreur serveur');
      return data;
    } catch (error) {
      console.error('API Error:', error);
      throw error;
    }
  },
  get: (url) => API.request(url),
  post: (url, body) => API.request(url, { method: 'POST', body: JSON.stringify(body) }),
  put: (url, body) => API.request(url, { method: 'PUT', body: JSON.stringify(body) }),
  delete: (url) => API.request(url, { method: 'DELETE' }),
};

// ========== GLOBAL STATE ==========
const state = {
  isPlaying: false,
  currentTrack: null,
  audio: new Audio(),
  theme: localStorage.getItem('sv_theme') || 'dark',
  notifCount: 0,
  sseNotif: null,
  sseChat: null,
  currentRoomId: null,
};

// ========== INIT ==========
document.addEventListener('DOMContentLoaded', () => {
  applyTheme(state.theme);
  initNavbar();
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

  if (APP_CONFIG?.isAuthenticated) {
    connectNotificationSSE();
    loadRecommendations();
  }

  // Init live chat if on player page
  const chatContainer = document.getElementById('liveChat');
  if (chatContainer) {
    const movieId = chatContainer.dataset.movieId;
    if (movieId) initLiveChat(`movie_${movieId}`);
  }
});

// ========== DARK / LIGHT MODE ==========
function applyTheme(theme) {
  document.documentElement.setAttribute('data-theme', theme);
  state.theme = theme;
  localStorage.setItem('sv_theme', theme);

  const icon = document.querySelector('#themeToggle i');
  if (icon) {
    icon.className = theme === 'dark' ? 'fas fa-sun' : 'fas fa-moon';
  }
}

function initThemeToggle() {
  // Inject toggle button into nav actions
  const navActions = document.querySelector('.nav-actions');
  if (!navActions) return;

  const btn = document.createElement('button');
  btn.id = 'themeToggle';
  btn.className = 'theme-toggle';
  btn.title = 'Changer le thème';
  btn.innerHTML = `<i class="fas fa-${state.theme === 'dark' ? 'sun' : 'moon'}"></i>`;
  btn.addEventListener('click', () => {
    const newTheme = state.theme === 'dark' ? 'light' : 'dark';
    applyTheme(newTheme);
    showToast(newTheme === 'dark' ? '🌙 Mode sombre activé' : '☀️ Mode clair activé', 'info');
  });

  // Insert before first child
  navActions.insertBefore(btn, navActions.firstChild);
}

// ========== NAVBAR ==========
function initNavbar() {
  const navbar = document.getElementById('navbar');
  if (!navbar) return;
  window.addEventListener('scroll', () => {
    navbar.classList.toggle('scrolled', window.scrollY > 50);
  }, { passive: true });
}

function initMobileMenu() {
  const toggle = document.getElementById('mobileToggle');
  const navLinks = document.getElementById('navLinks');
  if (!toggle || !navLinks) return;

  toggle.addEventListener('click', () => {
    navLinks.classList.toggle('active');
    toggle.querySelector('i').className = navLinks.classList.contains('active')
      ? 'fas fa-times' : 'fas fa-bars';
  });

  navLinks.querySelectorAll('a:not(.nav-search a)').forEach(link => {
    link.addEventListener('click', () => {
      navLinks.classList.remove('active');
      toggle.querySelector('i').className = 'fas fa-bars';
    });
  });
}

// ========== SEARCH ==========
function initSearch() {
  const input = document.getElementById('searchInput');
  const dropdown = document.getElementById('searchDropdown');
  if (!input) return;

  let debounceTimer;

  input.addEventListener('input', () => {
    clearTimeout(debounceTimer);
    const query = input.value.trim();
    if (query.length < 2) {
      if (dropdown) dropdown.style.display = 'none';
      return;
    }
    debounceTimer = setTimeout(() => fetchSuggestions(query, dropdown), 300);
  });

  document.addEventListener('click', (e) => {
    if (dropdown && !e.target.closest('.nav-search')) dropdown.style.display = 'none';
  });

  input.addEventListener('keypress', (e) => {
    if (e.key === 'Enter') {
      const q = input.value.trim();
      if (q) window.location.href = `/movies?search=${encodeURIComponent(q)}`;
    }
  });
}

async function fetchSuggestions(query, dropdown) {
  try {
    const data = await API.get(`/api/search/suggestions?q=${encodeURIComponent(query)}`);
    if (!dropdown || !data.data.length) { if (dropdown) dropdown.style.display = 'none'; return; }

    dropdown.innerHTML = data.data.map(item => `
      <a href="${item.url}" style="display:flex;align-items:center;gap:12px;padding:10px 16px;border-bottom:1px solid var(--border);transition:var(--transition);"
         onmouseover="this.style.background='rgba(124,92,252,0.06)'" onmouseout="this.style.background='transparent'">
        <img src="${item.image || ''}" style="width:40px;height:40px;border-radius:6px;object-fit:cover;background:var(--bg-elevated);" onerror="this.style.display='none'">
        <div style="flex:1;min-width:0;">
          <div style="font-weight:600;font-size:0.9rem;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${item.title}</div>
          <div style="font-size:0.75rem;color:var(--text-muted);">${item.subtitle}</div>
        </div>
        <span class="badge badge-${item.type === 'movie' ? 'hd' : 'premium'}" style="font-size:0.6rem;">${item.type}</span>
      </a>
    `).join('');

    Object.assign(dropdown.style, {
      display: 'block',
      position: 'absolute',
      top: '100%',
      left: '0',
      right: '0',
      background: 'var(--bg-card)',
      border: '1px solid var(--border)',
      borderRadius: 'var(--radius)',
      maxHeight: '400px',
      overflowY: 'auto',
      zIndex: '2000',
      boxShadow: 'var(--shadow)',
    });
  } catch (e) { /* ignore */ }
}

// ========== NOTIFICATIONS ==========
function initNotifications() {
  // Inject notification bell into nav actions if authenticated
  if (!APP_CONFIG?.isAuthenticated) return;

  const navActions = document.querySelector('.nav-actions');
  if (!navActions) return;

  const wrapper = document.createElement('div');
  wrapper.style.cssText = 'position:relative;';
  wrapper.innerHTML = `
    <button class="notif-bell" id="notifBtn" title="Notifications">
      <i class="fas fa-bell"></i>
      <span class="notif-badge" id="notifBadge" style="display:none;">0</span>
    </button>
    <div class="notif-dropdown" id="notifDropdown">
      <div class="notif-header">
        <h4>Notifications</h4>
        <button onclick="markAllRead()">Tout marquer lu</button>
      </div>
      <div id="notifList" style="max-height:360px;overflow-y:auto;">
        <div style="padding:32px;text-align:center;color:var(--text-muted);">
          <i class="fas fa-spinner fa-spin"></i>
        </div>
      </div>
    </div>
  `;

  const themeBtn = document.getElementById('themeToggle');
  if (themeBtn) {
    navActions.insertBefore(wrapper, themeBtn.nextSibling);
  } else {
    navActions.insertBefore(wrapper, navActions.firstChild);
  }

  document.getElementById('notifBtn')?.addEventListener('click', (e) => {
    e.stopPropagation();
    toggleNotifDropdown();
  });

  document.addEventListener('click', () => {
    document.getElementById('notifDropdown')?.classList.remove('active');
  });

  loadNotifications();
}

function toggleNotifDropdown() {
  const dropdown = document.getElementById('notifDropdown');
  if (!dropdown) return;
  dropdown.classList.toggle('active');
  if (dropdown.classList.contains('active')) loadNotifications();
}

async function loadNotifications() {
  try {
    const data = await API.get('/api/notifications/');
    renderNotifications(data.data, data.unread_count);
  } catch (e) { /* ignore */ }
}

function renderNotifications(notifications, unreadCount) {
  const list = document.getElementById('notifList');
  const badge = document.getElementById('notifBadge');
  if (!list) return;

  state.notifCount = unreadCount;

  if (badge) {
    badge.textContent = unreadCount;
    badge.style.display = unreadCount > 0 ? 'flex' : 'none';
  }

  if (!notifications.length) {
    list.innerHTML = '<div style="padding:32px;text-align:center;color:var(--text-muted);"><i class="fas fa-bell-slash" style="font-size:1.5rem;margin-bottom:8px;display:block;"></i>Aucune notification</div>';
    return;
  }

  list.innerHTML = notifications.map(n => `
    <div class="notif-item ${n.is_read ? '' : 'unread'}" onclick="handleNotifClick('${n.link}', ${n.id})">
      ${!n.is_read ? '' : ''}
      <div class="notif-icon ${n.type}"><i class="fas ${n.icon}"></i></div>
      <div class="notif-content" style="flex:1;min-width:0;">
        <p><strong>${n.title}</strong><br>${n.message}</p>
        <span>${n.time_ago}</span>
      </div>
    </div>
  `).join('');
}

function handleNotifClick(link, id) {
  API.post(`/api/notifications/${id}/read`).catch(() => {});
  document.getElementById('notifDropdown')?.classList.remove('active');
  if (link) window.location.href = link;
}

async function markAllRead() {
  await API.post('/api/notifications/mark-read').catch(() => {});
  const badge = document.getElementById('notifBadge');
  if (badge) badge.style.display = 'none';
  document.querySelectorAll('.notif-item.unread').forEach(el => el.classList.remove('unread'));
  showToast('Toutes les notifications sont lues', 'success');
}

function connectNotificationSSE() {
  if (state.sseNotif) state.sseNotif.close();

  const evtSource = new EventSource('/api/notifications/stream');
  state.sseNotif = evtSource;

  evtSource.onmessage = (e) => {
    try {
      const data = JSON.parse(e.data);
      if (data.type === 'ping' || data.type === 'connected') return;
      state.notifCount++;
      const badge = document.getElementById('notifBadge');
      if (badge) {
        badge.textContent = state.notifCount;
        badge.style.display = 'flex';
        badge.style.animation = 'none';
        requestAnimationFrame(() => { badge.style.animation = 'pulse 2s infinite'; });
      }
      showToast(`🔔 ${data.title || 'Nouvelle notification'}`, 'info');
    } catch (e) { /* ignore */ }
  };

  evtSource.onerror = () => {
    evtSource.close();
    state.sseNotif = null;
    // Vérifier si la session est encore valide avant de reconnecter
    fetch('/api/notifications/', { credentials: 'same-origin' })
      .then(r => {
        if (r.ok) setTimeout(connectNotificationSSE, 5000); // réseau temporaire
        // 401/403 → pas de reconnexion
      })
      .catch(() => setTimeout(connectNotificationSSE, 10000)); // perte réseau
  };
}

// ========== AI RECOMMENDATIONS ==========
async function loadRecommendations() {
  const container = document.getElementById('recommendationsSection');
  if (!container) return;

  try {
    const data = await API.get('/api/recommendations/for-you');
    renderRecommendations(container, data.data);
  } catch (e) { /* ignore */ }
}

function renderRecommendations(container, data) {
  if (!data?.movies?.length && !data?.tracks?.length) return;

  const reasons = (data.reasons || []).map(r =>
    `<span class="recommendation-row"><i class="fas ${r.icon}"></i> ${r.text}</span>`
  ).join('');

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
      <h3 style="margin-bottom:16px;font-size:1rem;color:var(--text-secondary);">Films recommandés</h3>
      <div class="content-slider">${data.movies.map(movieCard).join('')}</div>
    ` : ''}
    ${data.tracks?.length ? `
      <h3 style="margin:24px 0 16px;font-size:1rem;color:var(--text-secondary);">Musique recommandée</h3>
      <div class="content-slider" style="gap:16px;">${data.tracks.map(trackCard).join('')}</div>
    ` : ''}
  `;

  // Rebind music cards
  container.querySelectorAll('.music-card').forEach(card => {
    card.addEventListener('click', () => {
      playTrack({
        id: card.dataset.trackId,
        title: card.dataset.title,
        artist: card.dataset.artist,
        cover: card.dataset.cover,
      });
    });
  });
}

function movieCard(m) {
  return `
    <div class="movie-card" onclick="window.location='/movie/${m.slug}'">
      <div class="movie-poster">
        <img src="${m.poster || `https://picsum.photos/seed/${m.id}/400/600`}" alt="${m.title}" loading="lazy">
        <div class="overlay"><div class="play-overlay-btn"><i class="fas fa-play"></i></div></div>
        <div class="movie-badges">
          <span class="badge badge-${m.access_type === 'premium' ? 'premium' : 'free'}">${m.access_type === 'premium' ? '<i class="fas fa-crown"></i> Premium' : 'Gratuit'}</span>
        </div>
        <div class="movie-quality"><span class="badge badge-hd">${m.quality}</span></div>
      </div>
      <div class="movie-info">
        <h3>${m.title}</h3>
        <div class="movie-meta">
          <span class="rating"><i class="fas fa-star"></i> ${m.rating}</span>
          <span>${m.year}</span>
        </div>
      </div>
    </div>
  `;
}

function trackCard(t) {
  return `
    <div class="music-card" style="min-width:160px;width:160px;" data-track-id="${t.id}" data-title="${t.title}" data-artist="${t.artist?.name || ''}" data-cover="${t.cover || ''}">
      <div class="music-cover">
        <img src="${t.cover || `https://picsum.photos/seed/t${t.id}/400/400`}" alt="${t.title}" loading="lazy">
        <div class="play-overlay"><div class="music-play-btn"><i class="fas fa-play"></i></div></div>
      </div>
      <h3>${t.title}</h3>
      <p class="artist">${t.artist?.name || 'Inconnu'}</p>
    </div>
  `;
}

// ========== LIVE CHAT ==========
function initLiveChat(roomId) {
  state.currentRoomId = roomId;

  const sendBtn = document.getElementById('chatSendBtn');
  const chatInput = document.getElementById('chatInput');

  if (!sendBtn || !chatInput) return;

  sendBtn.addEventListener('click', () => sendChatMessage(roomId, chatInput));
  chatInput.addEventListener('keypress', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendChatMessage(roomId, chatInput);
    }
  });

  connectChatSSE(roomId);

  // Update viewer count every 30s
  updateViewerCount(roomId);
  setInterval(() => updateViewerCount(roomId), 30000);
}

function connectChatSSE(roomId) {
  if (state.sseChat) state.sseChat.close();

  const evtSource = new EventSource(`/api/chat/stream/${roomId}`);
  state.sseChat = evtSource;

  evtSource.onmessage = (e) => {
    try {
      const data = JSON.parse(e.data);

      if (data.type === 'history') {
        const messages = document.getElementById('chatMessages');
        if (messages) {
          messages.innerHTML = '';
          data.messages.forEach(m => appendChatMessage(m));
        }
        return;
      }

      if (data.type === 'viewers') {
        updateViewerDisplay(data.count);
        return;
      }

      if (data.type === 'message') {
        appendChatMessage(data);
      }

      if (data.type === 'ping') return;

    } catch (e) { /* ignore */ }
  };
}

function appendChatMessage(msg) {
  const messages = document.getElementById('chatMessages');
  if (!messages) return;

  const isOwn = APP_CONFIG.userId && msg.user?.id === APP_CONFIG.userId;
  const el = document.createElement('div');
  el.className = `chat-message ${isOwn ? 'own' : ''}`;

  el.innerHTML = `
    ${!isOwn ? `<div class="chat-avatar">${(msg.user?.username || '?')[0].toUpperCase()}</div>` : ''}
    <div class="chat-bubble" style="${isOwn ? 'margin-left:auto;' : ''}">
      ${!isOwn ? `<div class="chat-user">${msg.user?.username || 'Anonyme'}${msg.user?.plan !== 'free' ? ' <i class="fas fa-crown" style="color:var(--warning);font-size:0.6rem;"></i>' : ''}</div>` : ''}
      <p>${escapeHtml(msg.text)}</p>
      <div class="chat-time">${msg.time_str || ''}</div>
    </div>
  `;

  messages.appendChild(el);
  messages.scrollTop = messages.scrollHeight;
}

async function sendChatMessage(roomId, input) {
  const text = input.value.trim();
  if (!text) return;

  if (!APP_CONFIG.isAuthenticated) {
    showToast('Connectez-vous pour participer au chat', 'warning');
    return;
  }

  try {
    await API.post(`/api/chat/send/${roomId}`, { message: text });
    input.value = '';
  } catch (err) {
    showToast(err.message || 'Erreur envoi', 'error');
  }
}

async function updateViewerCount(roomId) {
  try {
    const data = await API.get(`/api/chat/viewers/${roomId}`);
    updateViewerDisplay(data.count);
  } catch (e) { /* ignore */ }
}

function updateViewerDisplay(count) {
  const el = document.getElementById('viewerCount');
  if (el) el.textContent = `${count} spectateur${count > 1 ? 's' : ''}`;
}

// ========== VIDEO QUALITY SELECTOR ==========
function initVideoQualitySelector() {
  const container = document.getElementById('qualitySelector');
  if (!container) return;

  container.querySelectorAll('.quality-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      container.querySelectorAll('.quality-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      const quality = btn.dataset.quality;
      showToast(`Qualité ${quality} sélectionnée`, 'info');
      // TODO: changer la source vidéo
    });
  });
}

// ========== MUSIC PLAYER ==========
function initMusicCards() {
  document.querySelectorAll('.music-card').forEach(bindMusicCard);
}

function bindMusicCard(card) {
  card.addEventListener('click', (e) => {
    if (e.target.closest('.download-btn')) return;
    const track = {
      id: card.dataset.trackId,
      title: card.dataset.title,
      artist: card.dataset.artist,
      cover: card.dataset.cover,
    };
    if (track.id) playTrack(track);
  });
}

async function playTrack(track) {
  state.currentTrack = track;
  state.isPlaying = true;

  try { await API.post(`/api/music/tracks/${track.id}/play`); } catch (e) { /* ignore */ }

  updateMiniPlayer();
  showToast(`🎵 ${track.title} — ${track.artist}`, 'success');
}

function initMiniPlayer() {
  const player = document.getElementById('miniPlayer');
  if (!player) return;

  document.getElementById('miniPlayerClose')?.addEventListener('click', () => {
    player.style.display = 'none';
    state.isPlaying = false;
    state.currentTrack = null;
    state.audio.pause();
  });

  document.getElementById('miniPlayPause')?.addEventListener('click', () => {
    state.isPlaying = !state.isPlaying;
    const icon = document.querySelector('#miniPlayPause i');
    if (icon) icon.className = state.isPlaying ? 'fas fa-pause' : 'fas fa-play';
  });

  document.getElementById('miniVolume')?.addEventListener('input', (e) => {
    state.audio.volume = e.target.value / 100;
  });

  let progress = 0;
  setInterval(() => {
    if (state.isPlaying) {
      progress = (progress + 0.2) % 100;
      const fill = document.getElementById('miniProgress');
      if (fill) fill.style.width = progress + '%';
    }
  }, 1000);
}

function updateMiniPlayer() {
  const player = document.getElementById('miniPlayer');
  if (!player || !state.currentTrack) return;

  player.style.display = 'flex';
  const img = document.getElementById('miniPlayerImg');
  const title = document.getElementById('miniPlayerTitle');
  const artist = document.getElementById('miniPlayerArtist');
  const btn = document.querySelector('#miniPlayPause i');

  if (img) img.src = state.currentTrack.cover || '';
  if (title) title.textContent = state.currentTrack.title;
  if (artist) artist.textContent = state.currentTrack.artist;
  if (btn) btn.className = 'fas fa-pause';
}

// ========== DOWNLOADS ==========
function initDownloadButtons() {
  document.querySelectorAll('.download-btn').forEach(bindDownloadBtn);
}

function bindDownloadBtn(btn) {
  btn.addEventListener('click', async (e) => {
    e.stopPropagation();
    const trackId = btn.dataset.trackId;

    if (!APP_CONFIG.isAuthenticated) {
      showToast('Connectez-vous pour télécharger', 'warning');
      return;
    }

    if (!APP_CONFIG.isPremium) {
      showPremiumModal('téléchargement');
      return;
    }

    try {
      const data = await API.get(`/api/music/tracks/${trackId}/download`);
      showToast('📥 Téléchargement en cours...', 'success');
      const a = document.createElement('a');
      a.href = data.download_url;
      a.download = data.filename;
      a.click();
    } catch (error) {
      showToast(error.message, 'error');
    }
  });
}

// ========== WATCHLIST ==========
async function toggleWatchlist(movieId, btn) {
  if (!APP_CONFIG.isAuthenticated) {
    showToast('Connectez-vous pour ajouter à votre liste', 'warning');
    return;
  }

  try {
    const data = await API.post(`/api/movies/${movieId}/watchlist`);
    showToast(data.message, 'success');
    if (btn) {
      btn.innerHTML = data.in_watchlist
        ? '<i class="fas fa-check"></i> Dans la liste'
        : '<i class="fas fa-plus"></i> Ma Liste';
    }
  } catch (error) {
    showToast(error.message, 'error');
  }
}

// ========== REVIEWS ==========
async function submitReview(movieId, rating, comment) {
  try {
    await API.post(`/api/movies/${movieId}/reviews`, { rating, comment });
    showToast('Avis enregistré !', 'success');
    location.reload();
  } catch (error) {
    showToast(error.message, 'error');
  }
}

// ========== SUBSCRIPTION ==========
async function subscribe(plan) {
  if (!APP_CONFIG.isAuthenticated) {
    window.location.href = '/auth/login';
    return;
  }

  const btn = event?.target?.closest('button');
  if (btn) { btn.disabled = true; btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Traitement...'; }

  try {
    const data = await API.post('/api/subscriptions/create-checkout', { plan });
    if (data.checkout_url) {
      window.location.href = data.checkout_url;
    } else {
      showToast(data.message, 'success');
      setTimeout(() => location.reload(), 1500);
    }
  } catch (error) {
    showToast(error.message, 'error');
    if (btn) { btn.disabled = false; btn.innerHTML = `<i class="fas fa-crown"></i> Choisir ${plan}`; }
  }
}

// ========== AUTH ==========
function initLogout() {
  const logoutBtn = document.getElementById('logoutBtn');
  if (!logoutBtn) return;
  logoutBtn.addEventListener('click', async () => {
    try {
      await API.post('/auth/api/logout');
      showToast('👋 À bientôt !', 'success');
      setTimeout(() => window.location.href = '/', 1000);
    } catch (e) {
      window.location.href = '/';
    }
  });
}

// ========== PREMIUM MODAL ==========
function showPremiumModal(type = 'ce contenu') {
  const existing = document.querySelector('.modal-overlay');
  if (existing) existing.remove();

  const modal = document.createElement('div');
  modal.className = 'modal-overlay';
  modal.innerHTML = `
    <div class="modal">
      <div class="modal-icon"><i class="fas fa-crown"></i></div>
      <h3>Contenu Premium</h3>
      <p>Le ${type} est réservé aux membres Premium. Profitez de tous les contenus en illimité, en 4K et sans pub.</p>
      <div class="modal-actions">
        <button class="btn btn-outline btn-sm" onclick="this.closest('.modal-overlay').remove()">Plus tard</button>
        <a href="/pricing" class="btn btn-primary btn-sm"><i class="fas fa-crown"></i> Passer Premium</a>
      </div>
    </div>
  `;
  document.body.appendChild(modal);
  requestAnimationFrame(() => modal.classList.add('active'));
  modal.addEventListener('click', (e) => { if (e.target === modal) modal.remove(); });
}

// ========== TOAST ==========
function showToast(message, type = 'info') {
  let container = document.querySelector('.toast-container');
  if (!container) {
    container = document.createElement('div');
    container.className = 'toast-container';
    document.body.appendChild(container);
  }

  const icons = {
    success: 'fa-check-circle',
    error: 'fa-exclamation-circle',
    warning: 'fa-exclamation-triangle',
    info: 'fa-info-circle',
  };

  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  toast.innerHTML = `<i class="fas ${icons[type] || icons.info}"></i><span>${message}</span>`;
  container.appendChild(toast);

  // Max 5 toasts
  while (container.children.length > 5) container.removeChild(container.firstChild);

  setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transform = 'translateX(100px)';
    setTimeout(() => toast.remove(), 300);
  }, 4000);
}

// ========== SCROLL ANIMATIONS ==========
function initScrollAnimations() {
  const observer = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        entry.target.style.animation = 'fadeInUp 0.5s ease forwards';
        observer.unobserve(entry.target);
      }
    });
  }, { threshold: 0.08 });

  document.querySelectorAll('.feature-card, .movie-card, .music-card, .pricing-card').forEach(el => {
    el.style.opacity = '0';
    observer.observe(el);
  });
}

// ========== LAZY LOAD ==========
function initLazyLoad() {
  if (!('IntersectionObserver' in window)) return;

  const imgObserver = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        const img = entry.target;
        if (img.dataset.src) {
          img.src = img.dataset.src;
          img.removeAttribute('data-src');
        }
        imgObserver.unobserve(img);
      }
    });
  });

  document.querySelectorAll('img[data-src]').forEach(img => imgObserver.observe(img));
}

// ========== KEYBOARD SHORTCUTS ==========
function initKeyboardShortcuts() {
  document.addEventListener('keydown', (e) => {
    const active = document.activeElement.tagName;
    if (['INPUT', 'TEXTAREA', 'SELECT'].includes(active)) return;

    if (e.code === 'Space' && state.currentTrack) {
      e.preventDefault();
      state.isPlaying = !state.isPlaying;
      const icon = document.querySelector('#miniPlayPause i');
      if (icon) icon.className = state.isPlaying ? 'fas fa-pause' : 'fas fa-play';
    }

    if (e.code === 'Escape') {
      document.querySelector('.modal-overlay')?.remove();
      document.getElementById('notifDropdown')?.classList.remove('active');
    }

    if (e.ctrlKey && e.code === 'KeyK') {
      e.preventDefault();
      const searchInput = document.getElementById('searchInput');
      if (searchInput) {
        searchInput.focus();
        searchInput.select();
      }
    }

    if (e.code === 'KeyD' && e.altKey) {
      const newTheme = state.theme === 'dark' ? 'light' : 'dark';
      applyTheme(newTheme);
    }
  });
}

// ========== HELPERS ==========
function escapeHtml(text) {
  const div = document.createElement('div');
  div.appendChild(document.createTextNode(text));
  return div.innerHTML;
}

// ========== CONSOLE BRANDING ==========
console.log('%c🎬 StreamVault v2.0', 'font-size:20px;font-weight:800;color:#7c5cfc;');
console.log('%c⌨️  Ctrl+K = Recherche | Alt+D = Thème | Espace = Play/Pause', 'color:#6060a0;font-size:12px;');
