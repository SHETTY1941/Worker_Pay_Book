import api from './api';

// The first request of a visit may wake a sleeping server, so it may wait longer.
export const getAuthStatus = () => api.get('/auth/status', { timeout: 90000 });
export const setupLogin = (data) => api.post('/auth/setup', data);
export const login = (data) => api.post('/auth/login', data);
export const signup = (data) => api.post('/auth/signup', data);
export const updateProfile = (data) => api.put('/auth/profile', data);
export const getMe = () => api.get('/auth/me');
export const logout = () => api.post('/auth/logout');
export const logoutOthers = () => api.post('/auth/logout-others');
export const changeCredentials = (data) => api.put('/auth/credentials', data);
export const forgotPassword = (email, lang) => api.post('/auth/forgot', { email, lang });
export const resetWithCode = (data) => api.post('/auth/reset', data);
export const startEmailChange = (data) => api.post('/auth/recovery-email', data);
export const confirmEmailChange = (code) => api.post('/auth/recovery-email/verify', { code });
export const removeRecoveryEmail = (currentSecret) => api.post('/auth/recovery-email/remove', { currentSecret });
export const googleNonce = () => api.post('/auth/google/nonce');
export const googleSignIn = (credential) => api.post('/auth/google', { credential });
export const googleSignup = (data) => api.post('/auth/google/signup', data);
export const googleLink = (credential) => api.post('/auth/google/link', { credential });
export const googleUnlink = (currentSecret) => api.post('/auth/google/unlink', { currentSecret });
export const deleteMyAccount = (data) => api.post('/auth/account/delete', data);
