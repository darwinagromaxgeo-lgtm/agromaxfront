import axios from 'axios';
import { normalizeApiBaseUrl } from './apiUrl';

const API_URL = normalizeApiBaseUrl(import.meta.env.VITE_API_URL);

export const api = axios.create({
  baseURL: API_URL,
  headers: { 'Content-Type': 'application/json' },
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  const branchId = localStorage.getItem('selectedBranchId');
  if (branchId) config.headers['x-branch-id'] = branchId;
  return config;
});

export const SESSION_EXPIRED_EVENT = 'agromax:session-expired';

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const requestUrl: string = error.config?.url || '';
    const sentAuthorization = error.config?.headers?.Authorization || error.config?.headers?.authorization;
    const token = localStorage.getItem('token');
    // Only the session that sent the request expires; a late answer from a previous login is ignored.
    if (error.response?.status === 401 && !requestUrl.includes('/auth/login') && token && sentAuthorization === `Bearer ${token}`) {
      localStorage.removeItem('token');
      window.dispatchEvent(new CustomEvent(SESSION_EXPIRED_EVENT));
    }
    return Promise.reject(error);
  },
);
