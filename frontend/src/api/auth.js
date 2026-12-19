import api from './client';

export const login = (identifier, password, expectedRole) =>
  api
    .post('/auth/login', {
      identifier,
      password,
      ...(expectedRole ? { expected_role: expectedRole } : {}),
    })
    .then((res) => res.data);

export const demoLogin = (role) =>
  api.post('/auth/demo', { role }).then((res) => res.data);

export const register = (payload) =>
  api.post('/auth/register', payload).then((res) => res.data);

export const me = () =>
  api.get('/auth/me').then((res) => res.data);

export const updateBank = (payload) =>
  api.patch('/auth/bank', payload).then((res) => res.data);
