import axios from 'axios';

export const API_BASE_URL = `${(import.meta.env.VITE_API_BASE_URL || '').replace(/\/+$/, '')}/api`;

const api = axios.create({ baseURL: API_BASE_URL });

let isRefreshing = false;
let failedQueue = [];

const getRoleLoginPath = () => {
  try {
    const role = JSON.parse(localStorage.getItem('user') || '{}').role;
    const paths = {
      ADMIN: '/admin/login', PHARMACY: '/pharmacy/login', DOCTOR: '/doctor/login',
      DELIVERY_PARTNER: '/delivery/login', DONOR: '/donor/login', RECIPIENT: '/recipient/login',
    };
    return paths[role] || '/';
  } catch {
    return '/';
  }
};

const isAuthPage = (path) => [
  '/admin/login', '/pharmacy/login', '/doctor/login', '/delivery/login',
  '/donor/login', '/recipient/login', '/register', '/donor/register', '/recipient/register',
  '/admin/forgot-password', '/pharmacy/forgot-password', '/doctor/forgot-password',
  '/delivery/forgot-password', '/donor/forgot-password', '/recipient/forgot-password',
  '/doctor/register', '/doctor-register', '/pharmacy/register', '/pharmacy-register',
  '/delivery/register', '/delivery-register', '/staff-login', '/forgot-password', '/reset-password',
].some((route) => path === route || path.startsWith(`${route}/`));

const processQueue = (error, token = null) => {
  failedQueue.forEach((prom) => {
    if (error) {
      prom.reject(error);
    } else {
      prom.resolve(token);
    }
  });
  failedQueue = [];
};

api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;

    if (error.response?.status === 429) {
      const retryAfter = error.response.headers['retry-after'] || 5;
      const now = Date.now();
      const retryAt = now + retryAfter * 1000;
      localStorage.setItem('rateLimitedUntil', retryAt.toString());
      return Promise.reject(error);
    }

    if (error.response?.status === 401 && !originalRequest._retry && !originalRequest.signal?.aborted) {
      if (['/auth/login', '/auth/verify-2fa', '/auth/logout'].includes(originalRequest.url)) {
        return Promise.reject(error);
      }
      if (originalRequest.url === '/auth/refresh') {
        const loginPath = getRoleLoginPath();
        localStorage.removeItem('token');
        localStorage.removeItem('refreshToken');
        localStorage.removeItem('user');
        window.location.href = loginPath;
        return Promise.reject(error);
      }

      if (isRefreshing) {
        originalRequest._retry = true;
        return new Promise((resolve, reject) => {
          failedQueue.push({ resolve, reject });
        })
          .then((token) => {
            originalRequest.headers.Authorization = `Bearer ${token}`;
            return api(originalRequest);
          })
          .catch((err) => Promise.reject(err));
      }

      originalRequest._retry = true;
      isRefreshing = true;

      const refreshToken = localStorage.getItem('refreshToken');
      if (!refreshToken) {
        const loginPath = getRoleLoginPath();
        localStorage.removeItem('token');
        localStorage.removeItem('refreshToken');
        localStorage.removeItem('user');
        const path = window.location.pathname;
        if (!isAuthPage(path)) {
          window.location.href = loginPath;
        }
        isRefreshing = false;
        return Promise.reject(error);
      }

      try {
        const response = await axios.post(
          `${API_BASE_URL}/auth/refresh`,
          { refreshToken }
        );
        const { token: newToken, refreshToken: newRefreshToken } = response.data;
        if (!newToken || !newRefreshToken || localStorage.getItem('refreshToken') !== refreshToken) {
          processQueue(error);
          return Promise.reject(error);
        }
        localStorage.setItem('token', newToken);
        localStorage.setItem('refreshToken', newRefreshToken);
        processQueue(null, newToken);
        originalRequest.headers.Authorization = `Bearer ${newToken}`;
        return api(originalRequest);
      } catch (refreshError) {
        const loginPath = getRoleLoginPath();
        processQueue(refreshError, null);
        if (localStorage.getItem('refreshToken') !== refreshToken || ![400, 401, 403].includes(refreshError.response?.status)) {
          return Promise.reject(refreshError);
        }
        localStorage.removeItem('token');
        localStorage.removeItem('refreshToken');
        localStorage.removeItem('user');
        window.location.href = loginPath;
        return Promise.reject(refreshError);
      } finally {
        isRefreshing = false;
      }
    }

    return Promise.reject(error);
  }
);

export default api;
