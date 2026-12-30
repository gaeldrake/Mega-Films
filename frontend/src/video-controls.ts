/**
 * Contrôles vidéo personnalisés du lecteur (`/movie/<slug>`) :
 * lecture/pause, ±10 s, barre de progression (avec mise en tampon),
 * volume, sous-titres WebVTT quand les fichiers existent côté serveur
 * (`GET /api/stream/subtitle/<movie_id>/<langue>`), plein écran,
 * raccourcis clavier et sauvegarde régulière de la position en
 * secondes (reprise à la dernière position).
 *
 * Cette couche ne connaît pas la liste des épisodes : le titre et le
 * chargement du prochain épisode sont délégués à `player-page.ts`
 * via les callbacks.
 */

import { api, apiUrl, getCsrfToken } from "./api";
import { byId } from "./dom";
import { spaReload } from "./nav";

export interface VideoControlsCallbacks {
  getMovieId(): number;
  getEpisodeId(): number | null;
  /** Libellé du prochain épisode jouable, ou null s'il n'y en a pas. */
  getNextEpisodeLabel(): string | null;
  onNextEpisode(): void;
  /** Langues de sous-titres déclarées pour le titre (extraits du détail). */
  subtitleLanguages: string[];
}

const LANG_LABELS: Record<string, string> = {
  fr: "Français",
  en: "English",
  es: "Español",
  de: "Deutsch",
  it: "Italiano",
  pt: "Português",
  ar: "العربية",
  ja: "日本語",
  zh: "中文",
};

function labelFor(code: string): string {
  return LANG_LABELS[code.toLowerCase()] ?? code.toUpperCase();
}

function fmtTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  const total: number = Math.floor(seconds);
  const h: number = Math.floor(total / 3600);
  const m: number = Math.floor((total % 3600) / 60);
  const s: number = total % 60;
  const ss: string = String(s).padStart(2, "0");
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${ss}` : `${m}:${ss}`;
}

export function initVideoControls(signal: AbortSignal, cb: VideoControlsCallbacks): void {
  const block: HTMLElement | null = byId("videoBlock");
  const video: HTMLVideoElement | null = byId<HTMLVideoElement>("videoPlayer");
  const controls: HTMLElement | null = byId("videoControls");
  if (!block || !video || !controls || block.style.display === "none") return;

  const container: HTMLElement = byId("videoContainer") ?? block;
  const playBtn: HTMLButtonElement | null = byId<HTMLButtonElement>("vcPlayBtn");
  const backBtn: HTMLButtonElement | null = byId<HTMLButtonElement>("vcBackBtn");
  const fwdBtn: HTMLButtonElement | null = byId<HTMLButtonElement>("vcFwdBtn");
  const nextBtn: HTMLButtonElement | null = byId<HTMLButtonElement>("vcNextBtn");
  const muteBtn: HTMLButtonElement | null = byId<HTMLButtonElement>("vcMuteBtn");
  const volumeInput: HTMLInputElement | null = byId<HTMLInputElement>("vcVolume");
  const fullBtn: HTMLButtonElement | null = byId<HTMLButtonElement>("vcFullBtn");
  const seekEl: HTMLElement | null = byId("vcSeek");
  const playedEl: HTMLElement | null = byId("vcPlayed");
  const bufferedEl: HTMLElement | null = byId("vcBuffered");
  const thumbEl: HTMLElement | null = byId("vcThumb");
  const currentEl: HTMLElement | null = byId("vcCurrent");
  const durationEl: HTMLElement | null = byId("vcDuration");
  const flashEl: HTMLElement | null = byId("vcFlash");
  const ccBtn: HTMLButtonElement | null = byId<HTMLButtonElement>("vcCcBtn");
  const ccMenu: HTMLElement | null = byId("vcCcMenu");
  const errorBlock: HTMLElement | null = byId("videoErrorBlock");
  const endedBlock: HTMLElement | null = byId("videoEndedBlock");
  const endedTitle: HTMLElement | null = byId("videoEndedTitle");
  const endedNextBtn: HTMLButtonElement | null = byId<HTMLButtonElement>("videoNextBtn");
  const endedNextLabel: HTMLElement | null = byId("videoNextLabel");
  const replayBtn: HTMLButtonElement | null = byId<HTMLButtonElement>("videoReplayBtn");
  const countdownEl: HTMLElement | null = byId("videoNextCountdown");

  let hideTimer: ReturnType<typeof setTimeout> | undefined;
  let countdownTimer: ReturnType<typeof setInterval> | undefined;
  let lastSaveAt = 0;
  let scrubbing = false;
  let wasPlayingBeforeScrub = false;
  let clickTimer: ReturnType<typeof setTimeout> | undefined;
  let resumeDone = false;
  let availableSubs: string[] = [];

  // ------------------------------------------------------------ sauvegarde

  function savePayload(): Record<string, unknown> {
    const duration: number = video?.duration ?? 0;
    const current: number = video?.currentTime ?? 0;
    return {
      progress: duration > 0 ? (current / duration) * 100 : 0,
      position_seconds: current,
      episode_id: cb.getEpisodeId(),
    };
  }

  function savePosition(force = false): void {
    if (!video || !video.duration) return;
    const now: number = Date.now();
    if (!force && now - lastSaveAt < 5000) return;
    lastSaveAt = now;
    void api
      .post(`/api/movies/${cb.getMovieId()}/progress`, savePayload(), signal)
      .catch(() => undefined);
  }

  /** Sauvegarde « best effort » quand la page se ferme (fetch keepalive). */
  function saveAlive(): void {
    if (!video || !video.duration) return;
    void fetch(apiUrl(`/api/movies/${cb.getMovieId()}/progress`), {
      method: "POST",
      credentials: "include",
      keepalive: true,
      headers: { "Content-Type": "application/json", "X-CSRFToken": getCsrfToken() },
      body: JSON.stringify(savePayload()),
    }).catch(() => undefined);
  }

  window.addEventListener("pagehide", saveAlive, { signal });
  document.addEventListener(
    "visibilitychange",
    () => {
      if (document.visibilityState === "hidden") savePosition(true);
    },
    { signal },
  );

  // ------------------------------------------------------------ affichage

  // FontAwesome remplace les <i> par des <svg> : on régénère le nœud icône.
  function setIcon(btn: HTMLButtonElement | null, cls: string): void {
    if (!btn) return;
    btn.innerHTML = `<i class="fas ${cls}"></i>`;
  }

  function showFlash(cls: string): void {
    if (!flashEl) return;
    flashEl.innerHTML = `<i class="fas ${cls}"></i>`;
    flashEl.classList.remove("is-show");
    void flashEl.offsetWidth;
    flashEl.classList.add("is-show");
  }

  function showControls(): void {
    controls?.classList.remove("is-hidden");
    block?.classList.remove("is-controls-hidden");
    if (hideTimer !== undefined) clearTimeout(hideTimer);
    if (video && !video.paused && !scrubbing && !ccMenu?.classList.contains("is-open")) {
      hideTimer = setTimeout(hideControls, 2600);
    }
  }

  function hideControls(): void {
    if (!video || video.paused) return;
    controls?.classList.add("is-hidden");
    block?.classList.add("is-controls-hidden");
  }

  function updateProgressUi(): void {
    if (!video || !seekEl) return;
    const duration: number = video.duration || 0;
    const current: number = video.currentTime || 0;
    const pct: number = duration > 0 ? (current / duration) * 100 : 0;
    if (playedEl) playedEl.style.width = `${pct}%`;
    if (thumbEl) thumbEl.style.left = `${pct}%`;
    if (currentEl) currentEl.textContent = fmtTime(current);
    seekEl.setAttribute("aria-valuenow", String(Math.round(pct)));
    seekEl.setAttribute("aria-valuetext", `${fmtTime(current)} / ${fmtTime(duration)}`);
  }

  function refreshNextButton(): void {
    const label: string | null = cb.getNextEpisodeLabel();
    if (nextBtn) nextBtn.style.display = label ? "" : "none";
  }

  function updateVolumeIcon(): void {
    if (!video) return;
    const cls: string = video.muted || video.volume === 0
      ? "fa-volume-mute"
      : video.volume < 0.5
        ? "fa-volume-down"
        : "fa-volume-up";
    setIcon(muteBtn, cls);
    if (volumeInput && document.activeElement !== volumeInput) {
      volumeInput.value = String(video.muted ? 0 : video.volume);
    }
  }

  // ------------------------------------------------------------ actions

  function togglePlay(): void {
    if (!video) return;
    cancelCountdown();
    if (endedBlock) endedBlock.style.display = "none";
    if (video.paused || video.ended) {
      void video.play().catch(() => undefined);
    } else {
      video.pause();
    }
  }

  function seekBy(delta: number): void {
    if (!video || !Number.isFinite(video.duration)) return;
    cancelCountdown();
    if (endedBlock) endedBlock.style.display = "none";
    video.currentTime = Math.min(video.duration, Math.max(0, video.currentTime + delta));
    showFlash(delta < 0 ? "fa-undo" : "fa-redo");
    updateProgressUi();
    showControls();
  }

  function seekToRatio(ratio: number): void {
    if (!video || !Number.isFinite(video.duration)) return;
    cancelCountdown();
    if (endedBlock) endedBlock.style.display = "none";
    video.currentTime = Math.min(video.duration, Math.max(0, ratio * video.duration));
    updateProgressUi();
  }

  function toggleFullscreen(): void {
    if (document.fullscreenElement) {
      void document.exitFullscreen().catch(() => undefined);
      return;
    }
    void container.requestFullscreen?.().catch(() => undefined);
  }

  function stopCountdown(): void {
    if (countdownTimer !== undefined) {
      clearInterval(countdownTimer);
      countdownTimer = undefined;
    }
    if (countdownEl) countdownEl.textContent = "";
  }

  function cancelCountdown(): void {
    stopCountdown();
  }

  // ------------------------------------------------------------ événements vidéo

  video.addEventListener(
    "loadedmetadata",
    () => {
      if (durationEl) durationEl.textContent = fmtTime(video.duration || 0);
      if (!resumeDone) {
        resumeDone = true;
        const resume: number = Number(video.dataset.resumeSeconds ?? "0");
        if (resume > 2 && Number.isFinite(video.duration) && resume < video.duration - 5) {
          video.currentTime = resume;
        }
        delete video.dataset.resumeSeconds;
      }
      updateProgressUi();
      refreshNextButton();
      showControls();
    },
    { signal },
  );

  video.addEventListener("loadstart", () => {
    if (errorBlock) errorBlock.style.display = "none";
    if (endedBlock) endedBlock.style.display = "none";
    stopCountdown();
    resumeDone = false;
    if (durationEl) durationEl.textContent = "0:00";
    refreshNextButton();
    showControls();
  }, { signal });

  video.addEventListener("play", () => {
    setIcon(playBtn, "fa-pause");
    if (playBtn) playBtn.setAttribute("aria-label", "Pause");
    showFlash("fa-play");
    showControls();
  }, { signal });

  video.addEventListener("pause", () => {
    setIcon(playBtn, "fa-play");
    if (playBtn) playBtn.setAttribute("aria-label", "Lecture");
    showFlash("fa-pause");
    savePosition(true);
    showControls();
  }, { signal });

  video.addEventListener("timeupdate", () => {
    if (!scrubbing) updateProgressUi();
    savePosition(false);
  }, { signal });

  video.addEventListener("progress", () => {
    if (!video || !bufferedEl || video.buffered.length === 0 || !video.duration) return;
    const end: number = video.buffered.end(video.buffered.length - 1);
    bufferedEl.style.width = `${Math.min(100, (end / video.duration) * 100)}%`;
  }, { signal });

  video.addEventListener("ended", () => {
    savePosition(true);
    const label: string | null = cb.getNextEpisodeLabel();
    if (endedTitle) {
      endedTitle.textContent = label ? `Prochain épisode : ${label}` : "Fin de la vidéo";
    }
    if (endedNextBtn) endedNextBtn.style.display = label ? "" : "none";
    if (endedNextLabel) endedNextLabel.textContent = "Lecture immédiate";
    if (endedBlock) endedBlock.style.display = "";
    showControls();
    if (label) {
      let remaining = 3;
      if (countdownEl) countdownEl.textContent = `Lecture automatique dans ${remaining} s…`;
      stopCountdown();
      countdownTimer = setInterval(() => {
        remaining -= 1;
        if (remaining <= 0) {
          if (endedBlock) endedBlock.style.display = "none";
          stopCountdown();
          cb.onNextEpisode();
          return;
        }
        if (countdownEl) countdownEl.textContent = `Lecture automatique dans ${remaining} s…`;
      }, 1000);
    }
  }, { signal });

  signal.addEventListener("abort", stopCountdown);

  const onSourceError = (): void => {
    if (!video?.dataset.sourceUrl) return;
    if (errorBlock) errorBlock.style.display = "";
    showControls();
  };
  video.addEventListener("error", onSourceError, { signal });
  const sourceEl: HTMLElement | null = byId("videoSource");
  sourceEl?.addEventListener("error", onSourceError, { signal });

  // ------------------------------------------------------------ boutons

  playBtn?.addEventListener("click", togglePlay, { signal });
  backBtn?.addEventListener("click", () => seekBy(-10), { signal });
  fwdBtn?.addEventListener("click", () => seekBy(10), { signal });
  nextBtn?.addEventListener("click", () => cb.onNextEpisode(), { signal });
  fullBtn?.addEventListener("click", toggleFullscreen, { signal });
  muteBtn?.addEventListener(
    "click",
    () => {
      if (!video) return;
      video.muted = !video.muted;
      updateVolumeIcon();
      showControls();
    },
    { signal },
  );
  volumeInput?.addEventListener(
    "input",
    () => {
      if (!video || !volumeInput) return;
      const v: number = Number(volumeInput.value);
      video.volume = v;
      if (v > 0) video.muted = false;
      updateVolumeIcon();
      showControls();
    },
    { signal },
  );
  byId("videoErrorRetry")?.addEventListener("click", () => spaReload(), { signal });
  replayBtn?.addEventListener(
    "click",
    () => {
      if (!video) return;
      if (endedBlock) endedBlock.style.display = "none";
      stopCountdown();
      video.currentTime = 0;
      void video.play().catch(() => undefined);
    },
    { signal },
  );
  endedNextBtn?.addEventListener(
    "click",
    () => {
      if (endedBlock) endedBlock.style.display = "none";
      stopCountdown();
      cb.onNextEpisode();
    },
    { signal },
  );

  document.addEventListener(
    "fullscreenchange",
    () => {
      setIcon(fullBtn, document.fullscreenElement ? "fa-compress" : "fa-expand");
      showControls();
    },
    { signal },
  );

  // ------------------------------------------------------------ clic vidéo / survol

  video.addEventListener(
    "click",
    () => {
      if (clickTimer !== undefined) clearTimeout(clickTimer);
      clickTimer = setTimeout(togglePlay, 260);
    },
    { signal },
  );
  video.addEventListener(
    "dblclick",
    () => {
      if (clickTimer !== undefined) clearTimeout(clickTimer);
      toggleFullscreen();
    },
    { signal },
  );

  for (const type of ["pointermove", "pointerdown", "touchstart"] as const) {
    container.addEventListener(type, showControls, { signal, passive: true });
  }

  // ------------------------------------------------------------ barre de progression

  function ratioFromEvent(e: PointerEvent): number {
    if (!seekEl) return 0;
    const rect: DOMRect = seekEl.getBoundingClientRect();
    if (rect.width === 0) return 0;
    return Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
  }

  seekEl?.addEventListener(
    "pointerdown",
    (e: PointerEvent) => {
      if (!video) return;
      scrubbing = true;
      wasPlayingBeforeScrub = !video.paused;
      seekEl.setPointerCapture(e.pointerId);
      seekToRatio(ratioFromEvent(e));
      showControls();
      e.preventDefault();
    },
    { signal },
  );
  seekEl?.addEventListener(
    "pointermove",
    (e: PointerEvent) => {
      if (!scrubbing) return;
      seekToRatio(ratioFromEvent(e));
    },
    { signal },
  );
  const endScrub = (): void => {
    if (!scrubbing) return;
    scrubbing = false;
    savePosition(true);
    if (wasPlayingBeforeScrub && video && video.paused) {
      void video.play().catch(() => undefined);
    }
    showControls();
  };
  seekEl?.addEventListener("pointerup", endScrub, { signal });
  seekEl?.addEventListener("pointercancel", endScrub, { signal });
  seekEl?.addEventListener(
    "keydown",
    (e: KeyboardEvent) => {
      if (!video) return;
      if (e.key === "Home") {
        e.preventDefault();
        seekToRatio(0);
      } else if (e.key === "End") {
        e.preventDefault();
        seekToRatio(1);
      }
    },
    { signal },
  );

  // ------------------------------------------------------------ clavier global

  document.addEventListener(
    "keydown",
    (e: KeyboardEvent) => {
      if (!video) return;
      const target: HTMLElement | null = e.target as HTMLElement | null;
      if (!target) return;
      const tag: string = target.tagName;
      const isFormField: boolean =
        tag === "TEXTAREA" ||
        tag === "SELECT" ||
        target.isContentEditable ||
        (tag === "INPUT" && target.id !== "vcVolume");
      if (isFormField) return;

      const onPlayer: boolean =
        target === document.body || target === video || target === container || target.id === "vcSeek";
      const key: string = e.key;
      const lower: string = key.toLowerCase();

      if ((key === " " || lower === "k") && onPlayer) {
        e.preventDefault();
        togglePlay();
      } else if (key === "ArrowLeft" || lower === "j") {
        e.preventDefault();
        seekBy(-10);
      } else if (key === "ArrowRight" || lower === "l") {
        e.preventDefault();
        seekBy(10);
      } else if (key === "ArrowUp") {
        e.preventDefault();
        video.volume = Math.min(1, video.volume + 0.1);
        video.muted = false;
        updateVolumeIcon();
        showControls();
      } else if (key === "ArrowDown") {
        e.preventDefault();
        video.volume = Math.max(0, video.volume - 0.1);
        updateVolumeIcon();
        showControls();
      } else if (lower === "m") {
        video.muted = !video.muted;
        updateVolumeIcon();
        showControls();
      } else if (lower === "f") {
        toggleFullscreen();
      } else if (lower === "n") {
        if (cb.getNextEpisodeLabel()) cb.onNextEpisode();
      } else if (/^[0-9]$/.test(key) && onPlayer) {
        e.preventDefault();
        seekToRatio(Number(key) / 10);
      }
    },
    { signal },
  );

  // ------------------------------------------------------------ sous-titres

  function setSubtitleMode(code: string | null): void {
    if (!video) return;
    for (let i = 0; i < video.textTracks.length; i += 1) {
      const track: TextTrack = video.textTracks[i];
      track.mode = code !== null && track.language === code ? "showing" : "hidden";
    }
    ccMenu?.querySelectorAll<HTMLElement>("[data-cc]").forEach((item: HTMLElement) => {
      const active: boolean = item.dataset.cc === (code ?? "off");
      item.classList.toggle("is-active", active);
      item.setAttribute("aria-checked", String(active));
    });
    ccBtn?.classList.toggle("is-on", code !== null);
    ccBtn?.setAttribute("aria-pressed", String(code !== null));
  }

  function buildCcMenu(): void {
    if (!ccMenu) return;
    const itemHtml = (code: string, label: string, active: boolean): string =>
      `<button type="button" class="vc-cc-item${active ? " is-active" : ""}" role="menuitemradio" aria-checked="${active}" data-cc="${code}"><span>${label}</span>${active ? '<i class="fas fa-check"></i>' : ""}</button>`;
    ccMenu.innerHTML =
      itemHtml("off", "Désactivés", true) +
      availableSubs.map((code: string) => itemHtml(code, labelFor(code), false)).join("");
    ccMenu.querySelectorAll<HTMLElement>("[data-cc]").forEach((item: HTMLElement) => {
      item.addEventListener(
        "click",
        () => {
          const code: string | undefined = item.dataset.cc;
          setSubtitleMode(code && code !== "off" ? code : null);
          closeCcMenu();
          showControls();
        },
        { signal },
      );
    });
  }

  function closeCcMenu(): void {
    ccMenu?.classList.remove("is-open");
    ccBtn?.setAttribute("aria-expanded", "false");
  }

  ccBtn?.addEventListener(
    "click",
    () => {
      const open: boolean = ccMenu?.classList.toggle("is-open") ?? false;
      ccBtn.setAttribute("aria-expanded", String(open));
      showControls();
    },
    { signal },
  );
  document.addEventListener(
    "click",
    (e: MouseEvent) => {
      const t: HTMLElement | null = e.target as HTMLElement | null;
      if (t && ccMenu?.classList.contains("is-open") && !t.closest(".vc-cc-wrap")) {
        closeCcMenu();
      }
    },
    { signal },
  );

  async function probeSubtitles(): Promise<void> {
    for (const code of cb.subtitleLanguages) {
      try {
        const url: string = `/api/stream/subtitle/${cb.getMovieId()}/${encodeURIComponent(code)}`;
        const res: Response = await fetch(apiUrl(url), { credentials: "include", signal });
        if (!res.ok) continue;
        await res.body?.cancel().catch(() => undefined);
        const track: HTMLTrackElement = document.createElement("track");
        track.kind = "subtitles";
        track.srclang = code;
        track.label = labelFor(code);
        track.src = apiUrl(url);
        video?.appendChild(track);
        if (track.track) track.track.mode = "hidden";
        availableSubs.push(code);
      } catch {
        /* langue provisoirement indisponible */
      }
    }
    buildCcMenu();
    if (ccBtn && availableSubs.length === 0) {
      ccBtn.disabled = true;
      ccBtn.title = "Aucun sous-titre disponible";
      ccBtn.setAttribute("aria-label", "Aucun sous-titre disponible");
    }
  }
  void probeSubtitles();

  // ------------------------------------------------------------ état initial

  updateVolumeIcon();
  refreshNextButton();
  showControls();
}
