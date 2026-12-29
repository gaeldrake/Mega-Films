"use strict";
(() => {
  // frontend/src/navbar.ts
  function initNavbarMobile() {
    const mobileToggle = document.getElementById("mobileToggle");
    const mobileClose = document.getElementById("mobileClose");
    const navMenu = document.getElementById("navMenu");
    const navOverlay = document.getElementById("navOverlay");
    const hamburger = document.getElementById("hamburger");
    const navbar = document.getElementById("navbar");
    const navLinks = document.querySelectorAll(".nav-links a");
    const mobileAuthLinks = document.querySelectorAll(".mobile-menu-auth a");
    function openMenu() {
      if (!navMenu) return;
      navMenu.classList.add("open");
      if (navOverlay) navOverlay.classList.add("open");
      if (hamburger) hamburger.classList.add("active");
      document.body.style.overflow = "hidden";
    }
    function closeMenu() {
      if (!navMenu) return;
      navMenu.classList.remove("open");
      if (navOverlay) navOverlay.classList.remove("open");
      if (hamburger) hamburger.classList.remove("active");
      document.body.style.overflow = "";
    }
    if (mobileToggle) {
      mobileToggle.addEventListener("click", (e) => {
        e.stopPropagation();
        if (navMenu?.classList.contains("open")) {
          closeMenu();
        } else {
          openMenu();
        }
      });
    }
    if (mobileClose) {
      mobileClose.addEventListener("click", closeMenu);
    }
    if (navOverlay) {
      navOverlay.addEventListener("click", closeMenu);
    }
    navLinks.forEach((link) => {
      link.addEventListener("click", closeMenu);
    });
    mobileAuthLinks.forEach((link) => {
      link.addEventListener("click", closeMenu);
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && navMenu && navMenu.classList.contains("open")) {
        closeMenu();
      }
    });
    window.addEventListener("resize", () => {
      if (window.innerWidth > 1024 && navMenu && navMenu.classList.contains("open")) {
        closeMenu();
      }
    });
    let lastScroll = 0;
    window.addEventListener("scroll", () => {
      const currentScroll = window.pageYOffset;
      if (navbar) {
        if (currentScroll > 50) {
          navbar.classList.add("scrolled");
        } else {
          navbar.classList.remove("scrolled");
        }
        if (currentScroll > lastScroll && currentScroll > 200) {
          navbar.classList.add("hidden");
        } else {
          navbar.classList.remove("hidden");
        }
      }
      lastScroll = currentScroll;
    });
    const searchInputDesktop = document.getElementById("searchInput");
    const searchInputMobile = document.getElementById("searchInputMobile");
    if (searchInputMobile && searchInputDesktop) {
      searchInputMobile.addEventListener("input", () => {
        searchInputDesktop.value = searchInputMobile.value;
        searchInputDesktop.dispatchEvent(new Event("input", { bubbles: true }));
      });
      searchInputMobile.addEventListener("keydown", (e) => {
        if (e.key === "Enter") {
          searchInputDesktop.value = searchInputMobile.value;
          searchInputDesktop.dispatchEvent(new Event("input", { bubbles: true }));
          searchInputDesktop.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
          closeMenu();
        }
      });
    }
    document.querySelectorAll(".toast").forEach((toast) => {
      setTimeout(() => {
        toast.style.animation = "slideOutRight 0.4s ease forwards";
        setTimeout(() => {
          toast.remove();
        }, 400);
      }, 5e3);
    });
  }
  initNavbarMobile();
})();
