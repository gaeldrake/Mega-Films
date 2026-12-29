"use strict";
(() => {
  // frontend/src/api.ts
  function getCsrfToken() {
    return document.body?.dataset.csrfToken ?? "";
  }

  // frontend/src/dom.ts
  function byId(id) {
    return document.getElementById(id);
  }

  // frontend/src/admin.ts
  var ADMIN_TOAST_COLORS = {
    success: "var(--success)",
    error: "var(--danger)",
    warning: "var(--warning)",
    info: "var(--primary-light)"
  };
  var ADMIN_TOAST_ICONS = {
    success: "fa-check-circle",
    error: "fa-times-circle",
    warning: "fa-exclamation-triangle",
    info: "fa-info-circle"
  };
  function initAdminTheme() {
    const savedTheme = localStorage.getItem("sv_theme") || "dark";
    document.documentElement.setAttribute("data-theme", savedTheme);
    const icon = byId("themeIcon");
    if (icon) icon.className = savedTheme === "dark" ? "fas fa-sun" : "fas fa-moon";
  }
  function toggleAdminTheme() {
    const current = document.documentElement.getAttribute("data-theme");
    const next = current === "dark" ? "light" : "dark";
    document.documentElement.setAttribute("data-theme", next);
    localStorage.setItem("sv_theme", next);
    const icon = byId("themeIcon");
    if (icon) icon.className = next === "dark" ? "fas fa-sun" : "fas fa-moon";
  }
  function toggleSidebar() {
    const sidebar = byId("adminSidebar");
    const overlay = byId("sidebarOverlay");
    if (!sidebar || !overlay) return;
    const isOpen = sidebar.classList.contains("open");
    sidebar.classList.toggle("open");
    overlay.style.display = isOpen ? "none" : "block";
  }
  async function adminLogout() {
    try {
      await fetch("/auth/api/logout", {
        method: "POST",
        headers: { "X-CSRFToken": getCsrfToken(), "Content-Type": "application/json" },
        credentials: "same-origin"
      });
      window.location.href = "/auth/login";
    } catch {
      window.location.href = "/auth/login";
    }
  }
  function adminToast(msg, type = "info") {
    let c = byId("adminToastContainer");
    if (!c) {
      c = document.createElement("div");
      c.id = "adminToastContainer";
      c.style.cssText = "position:fixed;top:74px;right:20px;z-index:9999;display:flex;flex-direction:column;gap:8px;pointer-events:none;";
      document.body.appendChild(c);
    }
    const t = document.createElement("div");
    t.style.cssText = `background:var(--bg-card);border:1px solid var(--border);border-left:3px solid ${ADMIN_TOAST_COLORS[type]};border-radius:var(--radius);padding:12px 16px;font-size:0.85rem;max-width:320px;pointer-events:all;display:flex;align-items:center;gap:10px;box-shadow:var(--shadow);animation:toastIn 0.3s ease;`;
    const _i = document.createElement("i");
    _i.className = `fas ${ADMIN_TOAST_ICONS[type] || ADMIN_TOAST_ICONS.info}`;
    _i.style.color = ADMIN_TOAST_COLORS[type] || ADMIN_TOAST_COLORS.info;
    const _s = document.createElement("span");
    _s.textContent = msg;
    t.append(_i, _s);
    c.appendChild(t);
    setTimeout(() => {
      t.style.opacity = "0";
      t.style.transform = "translateX(20px)";
      setTimeout(() => t.remove(), 300);
    }, 4e3);
  }
  function asAdminToastType(value) {
    return value === "success" || value === "error" || value === "warning" || value === "info" ? value : "info";
  }
  function bindToastButtons() {
    document.querySelectorAll("[data-toast]").forEach((btn) => {
      btn.addEventListener("click", () => {
        adminToast(btn.dataset.toast ?? "", asAdminToastType(btn.dataset.toastType));
      });
    });
    document.querySelectorAll("[data-confirm-action]").forEach((btn) => {
      btn.addEventListener("click", () => {
        confirmDelete(btn.dataset.confirmAction, () => {
          adminToast(btn.dataset.successMessage ?? "", asAdminToastType(btn.dataset.successType));
        });
      });
    });
  }
  function confirmDelete(msg, onConfirm) {
    if (confirm(msg || "Confirmer la suppression ?")) onConfirm();
  }
  function bindConfirmForms() {
    document.querySelectorAll("form[data-confirm]").forEach((form) => {
      form.addEventListener("submit", (e) => {
        if (!confirm(form.dataset.confirm ?? "")) e.preventDefault();
      });
    });
    document.querySelectorAll("[data-auto-submit]").forEach((select) => {
      select.addEventListener("change", () => {
        select.form?.submit();
      });
    });
  }
  function previewImage(input, boxId) {
    const file = input.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const box = byId(boxId);
      if (!box || typeof reader.result !== "string") return;
      box.textContent = "";
      const img = document.createElement("img");
      img.src = reader.result;
      img.style.cssText = "width:100%;height:100%;object-fit:cover;";
      box.appendChild(img);
    };
    reader.readAsDataURL(file);
  }
  function showDuration(s) {
    const hint = byId("durationHint");
    if (!hint) return;
    if (!s) {
      hint.textContent = "\u2014";
      return;
    }
    const total = Number(s);
    const m = Math.floor(total / 60);
    const sec = total % 60;
    hint.textContent = `${m}:${String(sec).padStart(2, "0")}`;
  }
  function bindPreviewInputs() {
    const posterInput = document.querySelector(
      'input[name="poster"]'
    );
    posterInput?.addEventListener("change", () => previewImage(posterInput, "posterPreview"));
    const coverInput = document.querySelector(
      'input[name="cover"]'
    );
    coverInput?.addEventListener("change", () => previewImage(coverInput, "coverPreview"));
    const durationInput = document.querySelector(
      'input[name="duration"]'
    );
    durationInput?.addEventListener("input", () => showDuration(durationInput.value));
    document.querySelectorAll(".genre-pill").forEach((label) => {
      label.addEventListener("mouseover", () => {
        label.style.borderColor = "var(--primary)";
      });
      label.addEventListener("mouseout", () => {
        label.style.borderColor = "var(--border)";
      });
    });
    document.querySelectorAll(".chart-bar-v").forEach((bar) => {
      bar.addEventListener("mouseover", () => {
        bar.style.background = "var(--primary)";
      });
      bar.addEventListener("mouseout", () => {
        bar.style.background = "rgba(124,92,252,0.3)";
      });
    });
  }
  function switchSettingsTab(name, btn) {
    document.querySelectorAll('[id^="settings-"]').forEach((t) => {
      t.style.display = "none";
    });
    const panel = byId(`settings-${name}`);
    if (panel) panel.style.display = "block";
    document.querySelectorAll(".tab").forEach((t) => t.classList.remove("active"));
    btn.classList.add("active");
  }
  function bindSettingsTabs() {
    document.querySelectorAll("[data-settings-tab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        switchSettingsTab(btn.dataset.settingsTab ?? "", btn);
      });
    });
  }
  function hideAllPlanMenus() {
    document.querySelectorAll('[id^="plan-menu-"]').forEach((m) => {
      m.style.display = "none";
    });
  }
  function togglePlanMenu(id) {
    const menu = byId(`plan-menu-${id}`);
    if (!menu) return;
    const isOpen = menu.style.display === "block";
    hideAllPlanMenus();
    menu.style.display = isOpen ? "none" : "block";
  }
  async function changePlan(userId, plan) {
    hideAllPlanMenus();
    try {
      const r = await fetch(`/admin/users/${userId}/change-plan`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-CSRFToken": getCsrfToken() },
        credentials: "same-origin",
        body: JSON.stringify({ plan })
      });
      if (r.ok) {
        adminToast(`Plan chang\xE9: ${plan}`, "success");
        setTimeout(() => location.reload(), 800);
      } else adminToast("Erreur", "error");
    } catch {
      adminToast("Erreur r\xE9seau", "error");
    }
  }
  function bindPlanMenus() {
    document.querySelectorAll("[data-plan-menu-user]").forEach((btn) => {
      btn.addEventListener("click", () => {
        togglePlanMenu(btn.dataset.planMenuUser ?? "");
      });
    });
    document.querySelectorAll("[data-change-plan-user]").forEach((btn) => {
      btn.addEventListener("click", () => {
        void changePlan(btn.dataset.changePlanUser ?? "", btn.dataset.changePlanValue ?? "");
      });
      btn.addEventListener("mouseover", () => {
        btn.style.background = "var(--bg-elevated)";
      });
      btn.addEventListener("mouseout", () => {
        btn.style.background = "none";
      });
    });
    document.addEventListener("click", (e) => {
      if (e.target instanceof Element && !e.target.closest(".plan-dropdown")) {
        hideAllPlanMenus();
      }
    });
  }
  function loadSidebarPremiumCount() {
    fetch("/api/users/count", { credentials: "same-origin" }).then((r) => r.ok ? r.json() : null).then((d) => {
      if (typeof d === "object" && d !== null && "premium_count" in d) {
        const count = d.premium_count;
        const el = byId("sidebarPremiumCount");
        if (el && count) el.textContent = String(count);
      }
    }).catch(() => void 0);
  }
  function initAdmin() {
    initAdminTheme();
    byId("sidebarToggle")?.addEventListener("click", toggleSidebar);
    byId("sidebarOverlay")?.addEventListener("click", toggleSidebar);
    document.querySelector("[data-admin-theme]")?.addEventListener("click", toggleAdminTheme);
    document.querySelector("[data-admin-logout]")?.addEventListener("click", () => {
      void adminLogout();
    });
    bindToastButtons();
    bindConfirmForms();
    bindPreviewInputs();
    bindSettingsTabs();
    bindPlanMenus();
    loadSidebarPremiumCount();
  }
  document.addEventListener("DOMContentLoaded", initAdmin);
})();
