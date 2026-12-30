/**
 * Écran « Qui regarde ? » (`/profiles`) : choix du profil actif après
 * connexion. Chaque profil a sa liste, son historique, sa progression et
 * ses recommandations ; le profil enfant est filtré par classification
 * d'âge côté serveur. Limites : 1 profil (free/premium), 6 (family).
 */

import { api, errorMessage } from "../api";
import { byId, escapeHtml } from "../dom";
import { spaNavigate } from "../nav";
import { refreshActiveProfileLabel } from "../shell";
import { showToast } from "../ui";
import type { PageContext } from "../router";
import type {
  ViewingProfileResponse,
  ProfilesResponse,
  SelectProfileResponse,
  ViewingProfile,
} from "../types/api";

const AVATAR_CHOICES: readonly string[] = [
  "🙂", "😎", "🦁", "🐯", "🦊", "🐼", "🦄", "🐶",
  "🐱", "🐰", "🦉", "🐢", "⭐", "🚀", "🎬", "⚽",
];

const HTML = `<section class="catalog-page profiles-page">
    <div class="container profiles-container">
        <div style="text-align:center;padding:var(--space-80) var(--space-20);" id="profilesLoading">
            <div class="loading-spinner"></div>
            <p style="color:var(--text-muted);margin-top:var(--space-16);">Chargement de vos profils…</p>
        </div>

        <div id="profilesAnon" style="display:none;text-align:center;padding:var(--space-64) var(--space-20);">
            <p style="font-size:var(--font-size-lg);margin-bottom:var(--space-24);">Connectez-vous pour choisir votre profil.</p>
            <a href="/auth/login" class="btn btn-primary"><i class="fas fa-sign-in-alt"></i> Se connecter</a>
        </div>

        <div id="profilesError" style="display:none;text-align:center;padding:var(--space-64) var(--space-20);">
            <p id="profilesErrorMessage" style="color:var(--text-muted);margin-bottom:var(--space-24);">Impossible de charger vos profils.</p>
            <a href="/" class="btn btn-outline">Retour à l'accueil</a>
        </div>

        <div id="profilesMain" style="display:none;">
            <h1 class="profiles-title">Qui regarde ?</h1>

            <div class="profiles-grid" id="profilesGrid"></div>

            <p class="profiles-limit" id="profilesLimit"></p>

            <div class="profiles-actions">
                <button type="button" class="btn btn-outline" id="profilesManageBtn"><i class="fas fa-cog"></i> Gérer les profils</button>
                <button type="button" class="btn btn-primary" id="profilesAddBtn"><i class="fas fa-plus"></i> Ajouter un profil</button>
            </div>

            <form id="profileForm" class="profile-form" style="display:none;" novalidate>
                <h3 id="profileFormTitle">Nouveau profil</h3>
                <label class="profile-field">
                    <span>Nom du profil</span>
                    <input type="text" id="profileNameInput" maxlength="60" placeholder="Nom du profil">
                </label>
                <span class="profile-field-label">Avatar</span>
                <div class="avatar-picker" id="avatarPicker"></div>
                <label class="profile-kid-toggle">
                    <input type="checkbox" id="profileKidInput">
                    <span>Profil enfant — catalogue filtré selon la classification d'âge (PG et moins)</span>
                </label>
                <div class="profile-form-actions">
                    <button type="submit" class="btn btn-primary" id="profileFormSubmit">Créer le profil</button>
                    <button type="button" class="btn btn-outline" id="profileFormCancel">Annuler</button>
                </div>
            </form>
        </div>
    </div>
</section>`;

interface ProfilesState {
  profiles: ViewingProfile[];
  activeId: number | null;
  limit: number;
  manageMode: boolean;
  editingId: number | null;
  selectedAvatar: string;
}

const state: ProfilesState = {
  profiles: [],
  activeId: null,
  limit: 1,
  manageMode: false,
  editingId: null,
  selectedAvatar: AVATAR_CHOICES[0],
};

function showBlock(id: string): void {
  for (const blockId of ["profilesLoading", "profilesAnon", "profilesError", "profilesMain"]) {
    const el: HTMLElement | null = byId(blockId);
    if (el) el.style.display = blockId === id ? "" : "none";
  }
}

function profileCardHtml(profile: ViewingProfile): string {
  const isActive: boolean = profile.id === state.activeId;
  return `<div class="profile-card${isActive ? " is-active" : ""}" data-profile-card="${profile.id}">
        <button type="button" class="profile-select" data-select-profile="${profile.id}" aria-label="${isActive ? "Profil actuel : " : "Choisir le profil "}${escapeHtml(profile.name)}">
            <span class="profile-avatar" aria-hidden="true">${escapeHtml(profile.avatar || "🙂")}</span>
            <span class="profile-name">${escapeHtml(profile.name)}</span>
            ${profile.is_kid ? '<span class="profile-kid-badge"><i class="fas fa-child"></i> Enfant</span>' : ""}
            ${isActive ? '<span class="profile-active-badge"><i class="fas fa-check"></i> Actuel</span>' : ""}
        </button>
        <div class="profile-card-actions">
            <button type="button" class="btn btn-outline btn-sm" data-edit-profile="${profile.id}"><i class="fas fa-pencil-alt"></i> Modifier</button>
            <button type="button" class="btn btn-outline btn-sm profile-delete-btn" data-delete-profile="${profile.id}"><i class="fas fa-trash"></i> Supprimer</button>
        </div>
    </div>`;
}

function render(): void {
  const grid: HTMLElement | null = byId("profilesGrid");
  if (grid) {
    grid.innerHTML = state.profiles.map(profileCardHtml).join("");
    grid.classList.toggle("is-manage", state.manageMode);
  }

  const limit: HTMLElement | null = byId("profilesLimit");
  if (limit) {
    limit.textContent = `${state.profiles.length} profil${state.profiles.length > 1 ? "s" : ""} sur ${state.limit} inclus dans votre offre.`;
  }

  const addBtn: HTMLElement | null = byId("profilesAddBtn");
  if (addBtn) addBtn.style.display = state.profiles.length < state.limit ? "" : "none";

  const manageBtn: HTMLElement | null = byId("profilesManageBtn");
  if (manageBtn) {
    manageBtn.innerHTML = state.manageMode
      ? '<i class="fas fa-check"></i> Terminer'
      : '<i class="fas fa-cog"></i> Gérer les profils';
  }
}

function renderAvatarPicker(): void {
  const picker: HTMLElement | null = byId("avatarPicker");
  if (!picker) return;
  picker.innerHTML = AVATAR_CHOICES.map(
    (emoji: string) =>
      `<button type="button" class="avatar-choice${emoji === state.selectedAvatar ? " is-selected" : ""}" data-avatar-choice="${emoji}" aria-label="Avatar ${emoji}">${emoji}</button>`,
  ).join("");
}

function openForm(profile: ViewingProfile | null): void {
  state.editingId = profile ? profile.id : null;
  state.selectedAvatar = profile?.avatar || AVATAR_CHOICES[0];
  const nameInput: HTMLInputElement | null = byId<HTMLInputElement>("profileNameInput");
  if (nameInput) nameInput.value = profile?.name ?? "";
  const kidInput: HTMLInputElement | null = byId<HTMLInputElement>("profileKidInput");
  if (kidInput) kidInput.checked = profile ? profile.is_kid : false;
  const title: HTMLElement | null = byId("profileFormTitle");
  if (title) title.textContent = profile ? "Modifier le profil" : "Nouveau profil";
  const submit: HTMLElement | null = byId("profileFormSubmit");
  if (submit) submit.textContent = profile ? "Enregistrer" : "Créer le profil";
  renderAvatarPicker();
  const form: HTMLElement | null = byId("profileForm");
  if (form) form.style.display = "";
  nameInput?.focus();
}

function closeForm(): void {
  state.editingId = null;
  const form: HTMLElement | null = byId("profileForm");
  if (form) form.style.display = "none";
}

async function loadProfiles(signal?: AbortSignal): Promise<void> {
  const response: ProfilesResponse = await api.get<ProfilesResponse>("/api/users/profiles", signal);
  if (signal?.aborted) return;
  state.profiles = response.data.profiles;
  state.activeId = response.data.active_profile_id;
  state.limit = response.data.limit;
  showBlock("profilesMain");
  render();
}

async function selectProfile(id: number): Promise<void> {
  try {
    await api.post<SelectProfileResponse>(`/api/users/profiles/${id}/select`, {});
    await refreshActiveProfileLabel();
    spaNavigate("/");
  } catch (error) {
    showToast(errorMessage(error, "Impossible de choisir ce profil"), "error");
  }
}

async function deleteProfile(profile: ViewingProfile): Promise<void> {
  const ok: boolean = window.confirm(
    `Supprimer le profil « ${profile.name} » et ses données (liste, historique, progression) ?`,
  );
  if (!ok) return;
  try {
    await api.del(`/api/users/profiles/${profile.id}`);
    if (state.editingId === profile.id) closeForm();
    showToast("Profil supprimé", "success");
    await loadProfiles();
  } catch (error) {
    showToast(errorMessage(error, "Impossible de supprimer ce profil"), "error");
  }
}

async function submitForm(event: SubmitEvent): Promise<void> {
  event.preventDefault();
  const nameInput: HTMLInputElement | null = byId<HTMLInputElement>("profileNameInput");
  const kidInput: HTMLInputElement | null = byId<HTMLInputElement>("profileKidInput");
  const name: string = nameInput?.value.trim() ?? "";
  if (!name) {
    showToast("Le nom du profil est requis.", "error");
    nameInput?.focus();
    return;
  }
  const payload: { name: string; avatar: string; is_kid: boolean } = {
    name,
    avatar: state.selectedAvatar,
    is_kid: kidInput?.checked ?? false,
  };
  try {
    if (state.editingId !== null) {
      await api.put<ViewingProfileResponse>(`/api/users/profiles/${state.editingId}`, payload);
      showToast("Profil mis à jour", "success");
    } else {
      await api.post<ViewingProfileResponse>("/api/users/profiles", payload);
      showToast("Profil créé", "success");
    }
    closeForm();
    await loadProfiles();
    await refreshActiveProfileLabel();
  } catch (error) {
    showToast(errorMessage(error, "Impossible d'enregistrer le profil"), "error");
  }
}

/** Délégation capture : sélection / modification / suppression des cartes. */
function initDelegation(signal: AbortSignal): void {
  document.addEventListener(
    "click",
    (e: MouseEvent) => {
      const t: HTMLElement | null = e.target as HTMLElement | null;
      if (!t || !t.closest("#profilesGrid")) return;

      const deleteBtn: HTMLElement | null = t.closest<HTMLElement>("[data-delete-profile]");
      if (deleteBtn) {
        e.preventDefault();
        const id: number = Number(deleteBtn.dataset.deleteProfile);
        const profile: ViewingProfile | undefined = state.profiles.find((p) => p.id === id);
        if (profile) void deleteProfile(profile);
        return;
      }

      const editBtn: HTMLElement | null = t.closest<HTMLElement>("[data-edit-profile]");
      if (editBtn) {
        e.preventDefault();
        const id: number = Number(editBtn.dataset.editProfile);
        const profile: ViewingProfile | undefined = state.profiles.find((p) => p.id === id);
        if (profile) openForm(profile);
        return;
      }

      const selectBtn: HTMLElement | null = t.closest<HTMLElement>("[data-select-profile]");
      if (selectBtn) {
        e.preventDefault();
        const id: number = Number(selectBtn.dataset.selectProfile);
        if (state.manageMode) {
          const profile: ViewingProfile | undefined = state.profiles.find((p) => p.id === id);
          if (profile) openForm(profile);
          return;
        }
        void selectProfile(id);
      }
    },
    { capture: true, signal },
  );

  // Choix d'avatar dans le formulaire (délégation sur le formulaire lui-même).
  byId("avatarPicker")?.addEventListener("click", (e: MouseEvent) => {
    const t: HTMLElement | null = e.target as HTMLElement | null;
    const btn: HTMLElement | null = t?.closest<HTMLElement>("[data-avatar-choice]") ?? null;
    if (!btn || !btn.dataset.avatarChoice) return;
    state.selectedAvatar = btn.dataset.avatarChoice;
    renderAvatarPicker();
  });
}

export async function mount(ctx: PageContext): Promise<void> {
  document.title = "Qui regarde ? — Mega Films";
  ctx.root.innerHTML = HTML;

  state.manageMode = false;
  state.editingId = null;
  state.selectedAvatar = AVATAR_CHOICES[0];

  if (!ctx.user) {
    showBlock("profilesAnon");
    return;
  }

  initDelegation(ctx.signal);

  byId("profilesManageBtn")?.addEventListener("click", () => {
    state.manageMode = !state.manageMode;
    if (!state.manageMode) closeForm();
    render();
  });

  byId("profilesAddBtn")?.addEventListener("click", () => openForm(null));
  byId("profileFormCancel")?.addEventListener("click", () => closeForm());
  byId<HTMLFormElement>("profileForm")?.addEventListener("submit", (e: SubmitEvent) => {
    void submitForm(e);
  });

  try {
    await loadProfiles(ctx.signal);
  } catch (error) {
    if (ctx.signal.aborted) return;
    const message: HTMLElement | null = byId("profilesErrorMessage");
    if (message) {
      message.textContent = errorMessage(error, "Impossible de charger vos profils.");
    }
    showBlock("profilesError");
  }
}
