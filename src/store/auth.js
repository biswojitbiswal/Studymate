import { create } from "zustand";
import { API } from "@/lib/endpoint";

let refreshPromise = null;

const readAuthResponse = (payload) => ({
  token: payload?.accessToken ?? payload?.data?.accessToken ?? null,
  user: payload?.user ?? payload?.data?.user ?? null,
});

export const useAuthStore = create((set) => ({
  user: undefined,
  token: null,

  login: async (email, password, rememberMe = false, turnstileToken) => {
    const response = await fetch(`/api/v1${API.AUTH_SIGNIN}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ email, password, rememberMe, turnstileToken }),
    });
    const payload = await response.json();

    if (!response.ok) {
      throw new Error(payload?.message || "Signin failed");
    }

    const auth = readAuthResponse(payload);
    if (!auth.token || !auth.user) {
      throw new Error("Invalid signin response");
    }

    set(auth);
    return auth;
  },

  signup: async (signupPayload) => {
    const response = await fetch(`/api/v1${API.AUTH_SIGNUP}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify(signupPayload),
    });
    const payload = await response.json();

    if (!response.ok) {
      throw new Error(payload?.message || "Signup failed");
    }

    return { user: payload?.user ?? payload?.data?.user };
  },

  tryRefresh: async () => {
    if (refreshPromise) return refreshPromise;

    const refresh = async () => {
      try {
        const response = await fetch(`/api/v1${API.AUTH_REFRESH}`, {
          method: "POST",
          credentials: "include",
        });

        if (!response.ok) {
          set({ user: null, token: null });
          return null;
        }

        const payload = await response.json();
        const auth = readAuthResponse(payload);
        if (!auth.token || !auth.user) {
          set({ user: null, token: null });
          return null;
        }

        set(auth);
        return auth;
      } catch {
        set({ user: null, token: null });
        return null;
      } finally {
        refreshPromise = null;
      }
    };

    refreshPromise =
      typeof navigator !== "undefined" && navigator.locks
        ? navigator.locks.request("studynest-auth-refresh", refresh)
        : refresh();

    return refreshPromise;
  },

  clearAuth: () => set({ user: null, token: null }),

  logout: async () => {
    try {
      await fetch(`/api/v1${API.AUTH_SIGNOUT}`, {
        method: "POST",
        credentials: "include",
      });
    } catch {
      // Local logout must still complete when the server is unavailable.
    } finally {
      set({ user: null, token: null });
    }
  },
}));

export function getAuthToken() {
  return useAuthStore.getState().token;
}
