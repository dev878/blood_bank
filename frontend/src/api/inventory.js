import api from './client';

export const getInventory = (params) =>
  api.get('/inventory', { params }).then((res) => res.data);

export const getAvailability = () =>
  api.get('/inventory/availability').then((res) => res.data);

export const getExpiring = () =>
  api.get('/inventory/expiring').then((res) => res.data);

export const getWastage = () =>
  api.get('/inventory/wastage').then((res) => res.data);

export const discardItem = (id, data) =>
  api.patch(`/inventory/${id}/discard`, data).then((res) => res.data);
