import api from './client';

export const list = (params) =>
  api.get('/notifications', { params }).then((res) => res.data);

export const markRead = (id) =>
  api.patch(`/notifications/${id}/read`).then((res) => res.data);

export const markAllRead = () =>
  api.patch('/notifications/read-all').then((res) => res.data);

export const remove = (id) =>
  api.delete(`/notifications/${id}`).then((res) => res.data);
