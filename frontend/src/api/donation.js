import api from './client';

export const record = (data) =>
  api.post('/donations', data).then((res) => res.data);

export const list = (params) =>
  api.get('/donations', { params }).then((res) => res.data);

export const get = (id) =>
  api.get(`/donations/${id}`).then((res) => res.data);
