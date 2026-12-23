import axios from 'axios';

// Always "/api": Vite proxies it in development and vercel.json rewrites it in production,
// so the auth cookie stays first-party. VITE_API_URL is only for unusual setups.
const BASE = import.meta.env.VITE_API_URL || '/api';

const api = axios.create({ baseURL: BASE, withCredentials: true, timeout: 30000 });

// turn axios errors into a plain message the UI can show
api.interceptors.response.use(
  (res) => res,
  (err) => {
    const message = err.response?.data?.message || (err.code === 'ECONNABORTED' ? 'The server took too long to answer' : 'Network error, is the server running?');
    const e = new Error(message);
    e.status = err.response?.status;
    e.config = err.config;
    e.details = err.response?.data?.details;
    return Promise.reject(e);
  }
);

export const imageUrl = (id) => (id ? `${BASE}/images/${id}` : null);
export const postFileUrl = (postId, fileId) => `${BASE}/feed/posts/${postId}/files/${fileId}`;
export const chatFileUrl = (chatId, fileId, download) => `${BASE}/chat/conversations/${chatId}/files/${fileId}${download ? '?download=1' : ''}`;
// uploads get longer than the usual 30 seconds
export const UPLOAD = { timeout: 180000 };
export const fileUrl = (projectId, fileId) => `${BASE}/projects/${projectId}/files/${fileId}`;

export default api;
