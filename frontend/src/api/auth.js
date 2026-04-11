import api from './client';

export const login = (email, password) => api.post('/auth/login', { email, password }).then((res) => res.data);
export const register = (email, password, role, full_name, phone) => api.post('/auth/register', { email, password, role, full_name, phone }).then((res) => res.data);
export const me = () => api.get('/auth/me').then((res) => res.data);
