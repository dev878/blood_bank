import api from './client';

export const register = (data) =>
  api.post('/hospitals/register', data).then((res) => res.data);

export const getProfile = () =>
  api.get('/hospitals/me').then((res) => res.data);
