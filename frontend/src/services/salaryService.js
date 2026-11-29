import api from './api';

export const calculateSalary = (workerId, range) => api.post(`/workers/${workerId}/calculate`, range);
export const saveCalculation = (workerId, range) => api.post(`/workers/${workerId}/calculations`, range);
export const getCalculations = (workerId) => api.get(`/workers/${workerId}/calculations`);
export const getCalculation = (calculationId) => api.get(`/calculations/${calculationId}`);
export const deleteCalculation = (calculationId) => api.delete(`/calculations/${calculationId}`);
export const markPaid = (calculationId, payment) => api.post(`/calculations/${calculationId}/payment`, payment);
export const undoPayment = (calculationId) => api.delete(`/calculations/${calculationId}/payment`);
