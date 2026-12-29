/**
 * Page /profile : onglets, formulaires d'édition du profil et du mot de
 * passe, téléversement d'avatar et suppression de compte
 * (script inline historique de profile.html).
 */

import { apiUrl, api, errorMessage, getCsrfToken } from "./api";
import { byId } from "./dom";
import { showToast } from "./ui";
import type {
  ChangePasswordResponse,
  UpdateProfileResponse,
} from "./types/api";

function showProfileTab(tabName: string, btn: HTMLElement): void {
  document.querySelectorAll<HTMLElement>(".profile-tab").forEach((t: HTMLElement) => {
    t.style.display = "none";
  });
  document.querySelectorAll(".tabs .tab").forEach((t: Element) => t.classList.remove("active"));
  const panel: HTMLElement | null = byId(`tab-${tabName}`);
  if (panel) panel.style.display = "block";
  btn.classList.add("active");
}

function inputValue(id: string): string {
  const el: HTMLInputElement | HTMLTextAreaElement | null = byId<HTMLInputElement>(id);
  return el?.value ?? "";
}

async function uploadAvatar(input: HTMLInputElement): Promise<void> {
  const file: File | undefined = input.files?.[0];
  if (!file) return;
  const formData: FormData = new FormData();
  formData.append("avatar", file);
  try {
    const response: Response = await fetch(apiUrl("/api/users/profile"), {
      method: "PUT",
      headers: { "X-CSRFToken": getCsrfToken() },
      body: formData,
      credentials: "include",
    });
    const data: UpdateProfileResponse = (await response.json()) as UpdateProfileResponse;
    if (response.ok) {
      showToast("Avatar mis à jour !", "success");
      setTimeout(() => location.reload(), 1000);
    } else {
      throw new Error(data.message);
    }
  } catch (error) {
    showToast(errorMessage(error, "Erreur serveur"), "error");
  }
}

function confirmDeleteAccount(): void {
  if (confirm("⚠️ Cette action est irréversible. Supprimer votre compte ?")) {
    showToast("Fonctionnalité bientôt disponible", "info");
  }
}

export function initProfilePage(): void {
  document.querySelectorAll<HTMLElement>("[data-profile-tab]").forEach((btn: HTMLElement) => {
    btn.addEventListener("click", () => {
      showProfileTab(btn.dataset.profileTab ?? "", btn);
    });
  });

  byId<HTMLFormElement>("profileForm")?.addEventListener("submit", async (e: SubmitEvent) => {
    e.preventDefault();
    try {
      const data: UpdateProfileResponse = await api.put<UpdateProfileResponse>(
        "/api/users/profile",
        {
          username: inputValue("editUsername"),
          email: inputValue("editEmail"),
          bio: inputValue("editBio"),
        },
      );
      showToast("✅ " + data.message, "success");
    } catch (error) {
      showToast(errorMessage(error, "Erreur serveur"), "error");
    }
  });

  const passwordForm: HTMLFormElement | null = byId<HTMLFormElement>("passwordForm");
  passwordForm?.addEventListener("submit", async (e: SubmitEvent) => {
    e.preventDefault();
    try {
      const data: ChangePasswordResponse = await api.post<ChangePasswordResponse>(
        "/api/users/change-password",
        {
          current_password: inputValue("currentPassword"),
          new_password: inputValue("newPassword"),
        },
      );
      showToast("✅ " + data.message, "success");
      passwordForm.reset();
    } catch (error) {
      showToast(errorMessage(error, "Erreur serveur"), "error");
    }
  });

  const avatarInput: HTMLInputElement | null = byId<HTMLInputElement>("avatarUpload");
  avatarInput?.addEventListener("change", () => {
    void uploadAvatar(avatarInput);
  });

  byId("deleteAccountBtn")?.addEventListener("click", confirmDeleteAccount);
}
