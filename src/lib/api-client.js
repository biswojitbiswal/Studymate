import axios from "axios";
import qs from "qs";
import { useAuthStore } from "@/store/auth";

const api = axios.create({
  baseURL: "/api/v1",
  withCredentials: true,
  paramsSerializer: (params) =>
    qs.stringify(params, {
      arrayFormat: "repeat",
      skipNulls: true,
    }),
});

api.interceptors.request.use((config) => {
  const token = useAuthStore.getState().token;
  if (token) {
    config.headers = config.headers ?? {};
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

let redirectingToSignin = false;

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error?.config;

    if (
      error.response?.status !== 401 ||
      !originalRequest ||
      originalRequest._retry
    ) {
      return Promise.reject(error);
    }

    originalRequest._retry = true;
    const auth = await useAuthStore.getState().tryRefresh();

    if (auth?.token) {
      originalRequest.headers = originalRequest.headers ?? {};
      originalRequest.headers.Authorization = `Bearer ${auth.token}`;
      return api(originalRequest);
    }

    useAuthStore.getState().clearAuth();
    if (
      typeof window !== "undefined" &&
      window.location.pathname !== "/signin" &&
      !redirectingToSignin
    ) {
      redirectingToSignin = true;
      window.location.replace("/signin");
    }

    return Promise.reject(error);
  },
);

export default api;
