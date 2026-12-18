/**
 * API base URL. Fixed per build: release builds inject EXPO_PUBLIC_API_URL per profile and
 * `expo start` reads the local .env. There is no screen to switch servers in production.
 */
export const API_URL = (process.env.EXPO_PUBLIC_API_URL || 'http://localhost:4050').replace(/\/+$/, '');

/** `mock` when unset (Jest, `expo start` without .env): only an explicit `http` talks to a server. */
export const API_MODE: 'mock' | 'http' = process.env.EXPO_PUBLIC_API_MODE === 'http' ? 'http' : 'mock';
