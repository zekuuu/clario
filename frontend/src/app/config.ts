export const appConfig = {
  displayName: "Clario",
  packageName: "clario",
  version: "0.1.1",
  apiBaseUrl:
    import.meta.env.DEV ? (import.meta.env.VITE_API_BASE_URL ?? "http://127.0.0.1:8766/api/v1") : "http://127.0.0.1:8766/api/v1",
} as const;
