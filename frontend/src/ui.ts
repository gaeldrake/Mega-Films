/**
 * Éléments d'interface transverses : toasts, modale premium, animations
 * au scroll, chargement paresseux, navbar (défilement + menu mobile),
 * fermeture des toasts flash rendus côté serveur.
 */

import { escapeHtml } from "./dom";

export type ToastType = "success" | "error" | "warning" | "info";

const TOAST_ICONS: Record<ToastType, string> = {
  success: "fa-check-circle",
  error: "fa-exclamation-circle",
  warning: "fa-exclamation-triangle",
  info: "fa-info-circle",
};

export function showToast(message: string, type: ToastType = "info"): void {
  let container: HTMLElement | null = document.querySelector(".toast-container");
  if (!container) {
    container = document.createElement("div");
    container.className = "toast-container";
    document.body.appendChild(container);
  }

  const toast: HTMLDivElement = document.createElement("div");
  toast.className = `toast ${type}`;
  const iconEl: HTMLElement = document.createElement("i");
  iconEl.className = `fas ${TOAST_ICONS[type] || TOAST_ICONS.info}`;
  const msgEl: HTMLSpanElement = document.createElement("span");
  msgEl.textContent = message; // textContent : aucun HTML injecté possible
  toast.append(iconEl, msgEl);
  container.appendChild(toast);

  // Max 5 toasts
  while (container.children.length > 5 && container.firstChild !== null) {
    container.removeChild(container.firstChild);
  }

  setTimeout(() => {
    toast.style.opacity = "0";
    toast.style.transform = "translateX(100px)";
    setTimeout(() => toast.remove(), 300);
  }, 4000);
}

export function showPremiumModal(type: string = "ce contenu"): void {
  const existing: Element | null = document.querySelector(".modal-overlay");
  if (existing) existing.remove();

  const modal: HTMLDivElement = document.createElement("div");
  modal.className = "modal-overlay";
  modal.innerHTML = `
    <div class="modal">
      <div class="modal-icon"><i class="fas fa-crown"></i></div>
      <h3>Contenu Premium</h3>
      <p>Le ${escapeHtml(type)} est réservé aux membres Premium. Profitez de tous les contenus en illimité, en 4K et sans pub.</p>
      <div class="modal-actions">
        <button class="btn btn-outline btn-sm" data-modal-close type="button">Plus tard</button>
        <a href="/pricing" class="btn btn-primary btn-sm"><i class="fas fa-crown"></i> Passer Premium</a>
      </div>
    </div>
  `;
  document.body.appendChild(modal);

  const closeBtn: HTMLButtonElement | null = modal.querySelector("[data-modal-close]");
  closeBtn?.addEventListener("click", () => modal.remove());

  requestAnimationFrame(() => modal.classList.add("active"));
  modal.addEventListener("click", (e: MouseEvent) => {
    if (e.target === modal) modal.remove();
  });
}

/** Fermeture des toasts « flash » rendus côté serveur (base.html). */
export function initToastDismiss(): void {
  document.querySelectorAll<HTMLButtonElement>(".toast-dismiss").forEach((btn) => {
    btn.addEventListener("click", () => {
      btn.closest(".toast")?.remove();
    });
  });
}

/** Barre de navigation : fond « scrolled » après 50 px de défilement. */
export function initNavbarScroll(): void {
  const navbar: HTMLElement | null = document.getElementById("navbar");
  if (!navbar) return;
  window.addEventListener(
    "scroll",
    () => {
      navbar.classList.toggle("scrolled", window.scrollY > 50);
    },
    { passive: true },
  );
}

/** Menu mobile historique de app.js (bascule de #navLinks + icône). */
export function initMobileMenu(): void {
  const toggle: HTMLElement | null = document.getElementById("mobileToggle");
  const navLinks: HTMLElement | null = document.getElementById("navLinks");
  if (!toggle || !navLinks) return;

  toggle.addEventListener("click", () => {
    navLinks.classList.toggle("active");
    const icon: HTMLElement | null = toggle.querySelector("i");
    if (icon) {
      icon.className = navLinks.classList.contains("active") ? "fas fa-times" : "fas fa-bars";
    }
  });

  navLinks.querySelectorAll("a:not(.nav-search a)").forEach((link) => {
    link.addEventListener("click", () => {
      navLinks.classList.remove("active");
      const icon: HTMLElement | null = toggle.querySelector("i");
      if (icon) icon.className = "fas fa-bars";
    });
  });
}

export function initScrollAnimations(): void {
  const observer: IntersectionObserver = new IntersectionObserver(
    (entries: IntersectionObserverEntry[]) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          (entry.target as HTMLElement).style.animation = "fadeInUp 0.5s ease forwards";
          observer.unobserve(entry.target);
        }
      });
    },
    { threshold: 0.08 },
  );

  document
    .querySelectorAll(".feature-card, .movie-card, .music-card, .pricing-card")
    .forEach((el) => {
      (el as HTMLElement).style.opacity = "0";
      observer.observe(el);
    });
}

export function initLazyLoad(): void {
  if (!("IntersectionObserver" in window)) return;

  const imgObserver: IntersectionObserver = new IntersectionObserver(
    (entries: IntersectionObserverEntry[]) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          const img: HTMLImageElement = entry.target as HTMLImageElement;
          if (img.dataset.src) {
            img.src = img.dataset.src;
            img.removeAttribute("data-src");
          }
          imgObserver.unobserve(img);
        }
      });
    },
  );

  document.querySelectorAll("img[data-src]").forEach((img) => imgObserver.observe(img));
}
