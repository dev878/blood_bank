import api from './client';

export const authAPI = {
  register: (data) => api.post('/auth/register', data),
  login: (data) => api.post('/auth/login', data),
  me: () => api.get('/auth/me'),
};

export const donorAPI = {
  createProfile: (data) => api.post('/donors', data),
  getMyProfile: () => api.get('/donors/me'),
  getDonor: (id) => api.get(`/donors/${id}`),
  listDonors: (params) => api.get('/donors', { params }),
  checkEligibility: (id) => api.get(`/donors/${id}/eligibility`),
  approve: (id) => api.patch(`/donors/${id}/approve`),
  defer: (id, data) => api.patch(`/donors/${id}/defer`, data),
  updateNotes: (id, data) => api.patch(`/donors/${id}/notes`, data),
};

export const inventoryAPI = {
  listInventory: (params) => api.get('/inventory', { params }),
  getAvailability: () => api.get('/inventory/availability'),
  getItem: (id) => api.get(`/inventory/${id}`),
};

export const donationAPI = {
  record: (data) => api.post('/donations', data),
  list: (params) => api.get('/donations', { params }),
  get: (id) => api.get(`/donations/${id}`),
};
