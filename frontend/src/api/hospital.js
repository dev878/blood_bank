import api from './client';

export const register = (data) => api.post('/hospitals/register', data).then(res => res.data);
export const getProfile = () => api.get('/hospitals/profile').then(res => res.data);
