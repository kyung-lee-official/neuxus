import { create } from "zustand";

export type AdminUser = {
  id: string;
  email: string | null;
  emailVerified: boolean;
  name: string | null;
  image: string | null;
};

export type MemberRole = "admin" | "moderator";

type AdminSessionState = {
  user: AdminUser | null;
  role: MemberRole | null;
  csrfToken: string | null;
  setSession: (user: AdminUser, role: MemberRole, csrfToken: string) => void;
  clear: () => void;
};

export const useAdminSessionStore = create<AdminSessionState>((set) => ({
  user: null,
  role: null,
  csrfToken: null,
  setSession: (user, role, csrfToken) => set({ user, role, csrfToken }),
  clear: () => set({ user: null, role: null, csrfToken: null }),
}));

/** Reads the CSRF token outside React (used by the API client). */
export function currentCsrfToken(): string | null {
  return useAdminSessionStore.getState().csrfToken;
}
