import api from './api';

export const getAvailableDeliveries = (page = 0, size = 20) =>
  api.get('/deliveries/available', { params: { page, size } }).then((r) => r.data);

export const acceptDelivery = (id) =>
  api.post(`/deliveries/${id}/accept`).then((r) => r.data);

export const getAssignedDeliveries = (page = 0, size = 20) =>
  api.get('/deliveries/assigned', { params: { page, size } }).then((r) => r.data);

export const updateDeliveryStatus = (id, status) =>
  api.put(`/deliveries/${id}/status`, { status }).then((r) => r.data);

export const updateDeliveryLocation = (id, location) =>
  api.put(`/deliveries/${id}/location`, location).then((r) => r.data);

export const getRecipientTrackings = () =>
  api.get('/deliveries/tracking').then((r) => r.data);

export const getRecipientTracking = (id) =>
  api.get(`/deliveries/${id}/tracking`).then((r) => r.data);

export const getIncomingDeliveries = () =>
  api.get('/deliveries/incoming').then((r) => r.data);

export const getReceivedDeliveries = () =>
  api.get('/deliveries/received').then((r) => r.data);

export const confirmDeliveryReceipt = (id, data) =>
  api.post(`/deliveries/${id}/receive`, data).then((r) => r.data);

export const rejectDeliveryReceipt = (id, data) =>
  api.post(`/deliveries/${id}/reject-receipt`, data).then((r) => r.data);

export const getDeliveryReceiptQr = (id) =>
  api.get(`/deliveries/${id}/receipt-qr`).then((r) => r.data);
