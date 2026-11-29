import api from './api';

export const getEntries = (workerId, { page = 1, limit = 15 } = {}) =>
  api.get(`/workers/${workerId}/entries`, { params: { page, limit } });
export const createEntry = (workerId, data) => api.post(`/workers/${workerId}/entries`, data);
export const updateEntry = (entryId, data) => api.put(`/entries/${entryId}`, data);
export const deleteEntry = (entryId) => api.delete(`/entries/${entryId}`);
