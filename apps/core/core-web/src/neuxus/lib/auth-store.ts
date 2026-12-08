import { create } from "zustand";

export type AdminUser = {
  id: string;
  email: string | null;
  emailVerified: boolean;
  name: string | null;
  image: string | null;
};

type AdminSessionState = {
  user: AdminUser | null;
  csrfToken: string | null;
  setSession: (user: AdminUser, csrfToken: string) => void;
  clear: () => void;
};

export const useAdminSessionStore = create<AdminSessionState>((set) => ({
  user: null,
  csrfToken: null,
  setSession: (user, csrfToken) => set({ user, csrfToken }),
  clear: () => set({ user: null, csrfToken: null }),
}));

/** Reads the CSRF token outside React (used by the API client). */
export function currentCsrfToken(): string | null {
  return useAdminSessionStore.getState().csrfToken;
}
