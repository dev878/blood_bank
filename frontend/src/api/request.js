import api from './client';

export const createRequest = (data) =>
  api.post('/requests', data).then((res) => res.data);

export const getMyRequests = () =>
  api.get('/requests/my-requests').then((res) => res.data);

export const getAllRequests = () =>
  api.get('/requests/all').then((res) => res.data);

export const fulfillRequest = (id, payload) =>
  api.patch(`/requests/${id}/fulfill`, payload).then((res) => res.data);

export const cancelRequest = (id) =>
  api.patch(`/requests/${id}/cancel`, {}).then((res) => res.data);

export const reserveUnits = (id, payload) =>
  api.post(`/requests/${id}/reserve`, payload).then((res) => res.data);

export const releaseReservation = (id, resId) =>
  api.delete(`/requests/${id}/reserve/${resId}`).then((res) => res.data);

export const getDispatches = (id) =>
  api.get(`/requests/${id}/dispatches`).then((res) => res.data);
