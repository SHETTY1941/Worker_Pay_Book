import api from './api';

export const getAttendance = (date) => api.get('/attendance', { params: { date } });
export const saveAttendance = (date, items) => api.post('/attendance', { date, items });
