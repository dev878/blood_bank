import api from './client';

export const createDonor = (data) =>
  api.post('/donors', data).then((res) => res.data);

export const getMyProfile = () =>
  api.get('/donors/me').then((res) => res.data);

export const getDonor = (id) =>
  api.get(`/donors/${id}`).then((res) => res.data);

export const lookupDonor = (q) =>
  api.get('/donors/lookup', { params: { q } }).then((res) => res.data);

export const listDonors = (params) =>
  api.get('/donors', { params }).then((res) => res.data);

export const getEligibility = (id) =>
  api.get(`/donors/${id}/eligibility`).then((res) => res.data);

export const checkEligibility = getEligibility;

export const getHealthPassport = (id) =>
  api.get(`/donors/${id}/health-passport`).then((res) => res.data);

export const submitScreening = (payload) =>
  api.post('/donors/me/screening', payload).then((res) => res.data);

export const approveDonor = (id) =>
  api.patch(`/donors/${id}/approve`, {}).then((res) => res.data);

export const approve = approveDonor;

export const deferDonor = (id, reasonOrPayload) => {
  const payload =
    typeof reasonOrPayload === 'string'
      ? { deferral_reason: reasonOrPayload }
      : reasonOrPayload || {};
  return api.patch(`/donors/${id}/defer`, payload).then((res) => res.data);
};

export const defer = deferDonor;

export const updateNotes = (id, data) =>
  api.patch(`/donors/${id}/notes`, data).then((res) => res.data);
