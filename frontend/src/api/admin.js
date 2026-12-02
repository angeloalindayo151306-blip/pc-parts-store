import { api } from './client.js';

// Admin product calls. The server checks the admin role on every one of them.
export const listAdminProducts = (token, { q = '', status = 'all', signal } = {}) => {
  const params = new URLSearchParams({ status, page: '1', limit: '100' });
  if (q.trim()) params.set('q', q.trim());
  return api(`/admin/products?${params}`, { token, signal });
};

export const createAdminProduct = (token, payload) =>
  api('/admin/products', { method: 'POST', body: payload, token });

export const updateAdminProduct = (token, id, patch) =>
  api(`/admin/products/${id}`, { method: 'PATCH', body: patch, token });

// Soft delete: the server hides the product but keeps the row.
export const hideAdminProduct = (token, id) =>
  api(`/admin/products/${id}`, { method: 'DELETE', token });

export const adjustAdminStock = (token, id, newStock, reason) =>
  api(`/admin/products/${id}/stock`, { method: 'POST', body: { newStock, reason }, token });

export const listStockHistory = (token, id) =>
  api(`/admin/products/${id}/adjustments`, { token });
