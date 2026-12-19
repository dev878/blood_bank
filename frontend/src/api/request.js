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
