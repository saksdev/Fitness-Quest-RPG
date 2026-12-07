import axios from 'axios';

const BASE_URL = (import.meta.env.VITE_BACKEND_API_URL || '').trim().replace(/\/+$/, '');

const api = axios.create({
  baseURL: BASE_URL,
  withCredentials: true,
  // Render free tier can take 50+ seconds on cold start
  timeout: 65000,
});

api.interceptors.response.use((response) => {
  const contentType = response?.headers?.['content-type'] || '';
  if (typeof response.data === 'string' && contentType.includes('text/html')) {
    return Promise.reject(
      new Error('API endpoint returned HTML instead of JSON. Check VITE_BACKEND_API_URL configuration.')
    );
  }
  return response;
});

// --- AUTH APIs ---
export const checkAuth = (config = {}) => api.get('/auth', config);
export const loginUser = (credentials) => api.post('/login', credentials);
export const signupUser = (userData) => api.post('/signup', userData);
export const forgotPassword = (email) => api.post('/forgot-password', { email });
export const resetPassword = (token, newPassword) =>
  api.post('/reset-password', { token, newPassword });
export const logoutUser = () => api.post('/logout', {});

// --- DASHBOARD APIs ---
export const fetchDashboardData = (config = {}) => api.get('/dashboard', config);
export const getDashboardSummary = (config = {}) => api.get('/api/dashboard/summary', config);

// --- ACTIVITY APIs ---
export const listActivities = (params = {}, config = {}) =>
  api.get('/api/activities', { params, ...config });
export const getActivity = (id, config = {}) => api.get(`/api/activities/${id}`, config);
export const createActivity = (payload) => api.post('/api/activities', payload);
export const updateActivity = (id, payload) => api.put(`/api/activities/${id}`, payload);
export const deleteActivity = (id) => api.delete(`/api/activities/${id}`);

// --- QUESTS, BOSS & HERO APIs ---
export const getQuests = (config = {}) => api.get('/api/quests', config);
export const claimQuestReward = (questId, periodKey) =>
  api.post(`/api/quests/${questId}/claim`, { periodKey });

export const getCurrentBoss = (config = {}) => api.get('/api/boss', config);
export const claimBossReward = (weekKey) => api.post('/api/boss/claim', { weekKey });

export const getHeroProfile = (config = {}) => api.get('/api/hero', config);

// --- AI COMPANION APIs ---
export const getAiInsights = (refresh = false, config = {}) =>
  api.get('/api/ai/insights', { params: refresh ? { refresh: 'true' } : {}, ...config });

// --- SUPPORT CHAT APIs ---
export const listSupportTickets = (config = {}) => api.get('/api/support/tickets', config);
export const createSupportTicket = (payload) => api.post('/api/support/tickets', payload);
export const getSupportTicket = (id, config = {}) => api.get(`/api/support/tickets/${id}`, config);
export const sendSupportMessage = (id, message) =>
  api.post(`/api/support/tickets/${id}/messages`, { message });

export const adminListSupportTickets = (status = '', config = {}) =>
  api.get('/api/support/admin/tickets', { params: status ? { status } : {}, ...config });
export const adminGetSupportTicket = (id, config = {}) =>
  api.get(`/api/support/admin/tickets/${id}`, config);
export const adminReplySupportTicket = (id, message) =>
  api.post(`/api/support/admin/tickets/${id}/messages`, { message });
export const adminUpdateSupportStatus = (id, status) =>
  api.patch(`/api/support/admin/tickets/${id}/status`, { status });

// --- PROFILE & SETTINGS APIs ---
export const getPublicProfile = (username, config = {}) =>
  api.get(`/api/public-profile/${username}`, config);
export const getProfile = (config = {}) => api.get('/api/profile', config);
export const uploadProfilePicture = (formData) =>
  api.post('/api/profile/upload-picture', formData);
export const updateSettings = (formData) => api.put('/api/settings', formData);
export const changePassword = (payload) => api.put('/api/settings/password', payload);

// --- HEALTH INTEGRATIONS APIs ---
export const listIntegrations = (config = {}) => api.get('/api/integrations', config);
export const getIntegrationConnectUrl = (provider = 'google_health') => {
  const origin = BASE_URL || window.location.origin;
  return `${origin}/api/integrations/${provider}/connect`;
};
export const triggerIntegrationSync = (provider = 'google_health') =>
  api.post(`/api/integrations/${provider}/sync`);
export const getIntegrationSyncHistory = (provider = 'google_health', limit = 10) =>
  api.get(`/api/integrations/${provider}/syncs`, { params: { limit } });
export const disconnectIntegration = (provider = 'google_health') =>
  api.post(`/api/integrations/${provider}/disconnect`);

// --- ADMIN SYSTEM CONFIG APIs ---
export const getAdminConfig = (config = {}) => api.get('/api/admin/config', config);
export const updateAdminConfigSection = (section, payload) =>
  api.put(`/api/admin/config/${section}`, payload);
export const clearAdminConfigSection = (section) =>
  api.delete(`/api/admin/config/${section}`);

// --- LEGACY FITBIT MIGRATION APIs ---
export const getFitbitStatus = (config = {}) => api.get('/api/dashboard/fitbit-status', config);
export const getFitbitData = (config = {}) => api.get('/api/dashboard/fitbit-data', config);
export const disconnectFitbit = () => api.post('/api/dashboard/disconnect-fitbit');
export const getFitbitConnectUrl = () => {
  const origin = BASE_URL || window.location.origin;
  return `${origin}/api/dashboard/connect-fitbit`;
};

export default api;
