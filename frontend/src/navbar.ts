/**
 * Barre de navigation : menu mobile (drawer), alternance au scroll,
 * synchronisation de la recherche mobile vers le champ bureau et
 * fermeture automatique des toasts. Migration de static/js/navbar.js.
 */

function initNavbarMobile(): void {
  const mobileToggle: HTMLElement | null = document.getElementById("mobileToggle");
  const mobileClose: HTMLElement | null = document.getElementById("mobileClose");
  const navMenu: HTMLElement | null = document.getElementById("navMenu");
  const navOverlay: HTMLElement | null = document.getElementById("navOverlay");
  const hamburger: HTMLElement | null = document.getElementById("hamburger");
  const navbar: HTMLElement | null = document.getElementById("navbar");
  const navLinks: NodeListOf<HTMLAnchorElement> = document.querySelectorAll<HTMLAnchorElement>(".nav-links a");
  const mobileAuthLinks: NodeListOf<HTMLAnchorElement> =
    document.querySelectorAll<HTMLAnchorElement>(".mobile-menu-auth a");

  // ============ OUVRIR ============
  function openMenu(): void {
    if (!navMenu) return;
    navMenu.classList.add("open");
    if (navOverlay) navOverlay.classList.add("open");
    if (hamburger) hamburger.classList.add("active");
    document.body.style.overflow = "hidden";
  }

  // ============ FERMER ============
  function closeMenu(): void {
    if (!navMenu) return;
    navMenu.classList.remove("open");
    if (navOverlay) navOverlay.classList.remove("open");
    if (hamburger) hamburger.classList.remove("active");
    document.body.style.overflow = "";
  }

  // Hamburger toggle
  if (mobileToggle) {
    mobileToggle.addEventListener("click", (e: MouseEvent) => {
      e.stopPropagation();
      if (navMenu?.classList.contains("open")) {
        closeMenu();
      } else {
        openMenu();
      }
    });
  }

  // Bouton X
  if (mobileClose) {
    mobileClose.addEventListener("click", closeMenu);
  }

  // Clic overlay
  if (navOverlay) {
    navOverlay.addEventListener("click", closeMenu);
  }

  // Fermer en cliquant un lien de navigation
  navLinks.forEach((link: HTMLAnchorElement) => {
    link.addEventListener("click", closeMenu);
  });

  // Fermer en cliquant un lien auth dans le drawer
  mobileAuthLinks.forEach((link: HTMLAnchorElement) => {
    link.addEventListener("click", closeMenu);
  });

  // Touche Escape
  document.addEventListener("keydown", (e: KeyboardEvent) => {
    if (e.key === "Escape" && navMenu && navMenu.classList.contains("open")) {
      closeMenu();
    }
  });

  // Fermer si resize au-dessus de 1024px
  window.addEventListener("resize", () => {
    if (window.innerWidth > 1024 && navMenu && navMenu.classList.contains("open")) {
      closeMenu();
    }
  });

  // ============ NAVBAR SCROLL ============
  let lastScroll: number = 0;

  window.addEventListener("scroll", () => {
    const currentScroll: number = window.pageYOffset;

    if (navbar) {
      // Fond au scroll
      if (currentScroll > 50) {
        navbar.classList.add("scrolled");
      } else {
        navbar.classList.remove("scrolled");
      }

      // Hide/show au scroll
      if (currentScroll > lastScroll && currentScroll > 200) {
        navbar.classList.add("hidden");
      } else {
        navbar.classList.remove("hidden");
      }
    }

    lastScroll = currentScroll;
  });

  // ============ SYNC RECHERCHE MOBILE → DESKTOP ============
  const searchInputDesktop: HTMLInputElement | null =
    document.getElementById("searchInput") as HTMLInputElement | null;
  const searchInputMobile: HTMLInputElement | null =
    document.getElementById("searchInputMobile") as HTMLInputElement | null;

  // Vérification stricte : le code ne s'exécute que si LES DEUX inputs existent sur la page actuelle
  if (searchInputMobile && searchInputDesktop) {
    searchInputMobile.addEventListener("input", () => {
      searchInputDesktop.value = searchInputMobile.value;
      searchInputDesktop.dispatchEvent(new Event("input", { bubbles: true }));
    });

    searchInputMobile.addEventListener("keydown", (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        searchInputDesktop.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
      }
      if (e.key === "Enter") {
        searchInputDesktop.value = searchInputMobile.value;
        searchInputDesktop.dispatchEvent(new Event("input", { bubbles: true }));
        searchInputDesktop.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
        closeMenu();
      }
    });
  }

  // ============ TOASTS AUTO-DISMISS ============
  document.querySelectorAll<HTMLElement>(".toast").forEach((toast: HTMLElement) => {
    setTimeout(() => {
      toast.style.animation = "slideOutRight 0.4s ease forwards";
      setTimeout(() => {
        toast.remove();
      }, 400);
    }, 5000);
  });
}

initNavbarMobile();
