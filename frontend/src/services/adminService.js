import api from './api';

export const getContractors = (status) => api.get('/admin/contractors', { params: status ? { status } : {} });
export const createContractor = (data) => api.post('/admin/contractors', data);
export const changeContractorStatus = (id, action) => api.post(`/admin/contractors/${id}/${action}`);
export const resetContractorSecret = (id, data) => api.post(`/admin/contractors/${id}/reset-secret`, data);
export const deleteContractor = (id, data) => api.delete(`/admin/contractors/${id}`, data ? { data } : undefined);
export const getAdminSettings = () => api.get('/admin/settings');
export const updateAdminSettings = (data) => api.put('/admin/settings', data);
export const assignOldData = (contractorId) => api.post('/admin/assign-old-data', { contractorId });
