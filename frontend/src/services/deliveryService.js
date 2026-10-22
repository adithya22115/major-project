import api from './api';

export const getAvailableDeliveries = (page = 0, size = 20) =>
  api.get('/deliveries/available', { params: { page, size } }).then((r) => r.data);

export const acceptDelivery = (id) =>
  api.post(`/deliveries/${id}/accept`).then((r) => r.data);

export const getAssignedDeliveries = (page = 0, size = 20) =>
  api.get('/deliveries/assigned', { params: { page, size } }).then((r) => r.data);

export const updateDeliveryStatus = (id, status) =>
  api.put(`/deliveries/${id}/status`, { status }).then((r) => r.data);
