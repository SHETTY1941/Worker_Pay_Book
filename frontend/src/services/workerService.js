import api from './api';

export const getWorkers = (status = 'ACTIVE', group = '') => api.get('/workers', { params: group ? { status, group } : { status } });
export const getWorker = (id) => api.get(`/workers/${id}`);
export const createWorker = (data) => api.post('/workers', data);
export const updateWorker = (id, data) => api.put(`/workers/${id}`, data);
export const archiveWorker = (id) => api.post(`/workers/${id}/archive`);
export const restoreWorker = (id) => api.post(`/workers/${id}/restore`);
export const deleteWorker = (id) => api.delete(`/workers/${id}`);
