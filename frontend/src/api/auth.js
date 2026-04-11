import api from './client';

export const login = (identifier, password) => api.post('/auth/login', { email: identifier, password }).then((res) => res.data);
export const register = (email, password, role, full_name, phone, abhaId) => api.post('/auth/register', { email, password, role, full_name, phone, abha_id: abhaId }).then((res) => res.data);
export const me = () => api.get('/auth/me').then((res) => res.data);
