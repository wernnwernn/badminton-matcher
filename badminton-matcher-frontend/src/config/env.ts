/**
 * API base URL configuration (similar to mycompany-frontend/src/env.js).
 * By default in Vite dev mode or same-origin production, relative '/api' is used.
 * Override with VITE_API_BASE_URL in .env when hosting frontend and backend on different origins.
 */
const configuredBaseUrl = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.trim();

export function getApiBaseUrl(): string {
  if (configuredBaseUrl) {
    return configuredBaseUrl.replace(/\/+$/, '');
  }
  return '';
}

export function apiUrl(path: string): string {
  const normalized = path.startsWith('/') ? path : `/${path}`;
  return `${getApiBaseUrl()}${normalized}`;
}
