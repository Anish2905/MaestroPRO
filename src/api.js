// ── Maestro Pro API Client ──────────────────────────────────
const BASE = '/api/v1';

async function request(url, options = {}) {
  const res = await fetch(BASE + url, {
    headers: { 'Content-Type': 'application/json', ...options.headers },
    ...options,
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
  return data;
}

export const api = {
  // Auth
  verifyPin: (pin) => request('/auth/verify', { method: 'POST', body: JSON.stringify({ pin }) }),
  changePin: (current_pin, new_pin) => request('/auth/change-pin', { method: 'PUT', body: JSON.stringify({ current_pin, new_pin }) }),

  // Dashboard
  getDashboard: () => request('/dashboard'),

  // Parties
  getParties: () => request('/parties'),
  getParty: (id) => request(`/parties/${id}`),
  createParty: (data) => request('/parties', { method: 'POST', body: JSON.stringify(data) }),
  updateParty: (id, data) => request(`/parties/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  deleteParty: (id) => request(`/parties/${id}`, { method: 'DELETE' }),

  // Invoices
  getInvoices: (params = {}) => {
    const qs = new URLSearchParams(params).toString();
    return request(`/invoices${qs ? '?' + qs : ''}`);
  },
  getInvoice: (id) => request(`/invoices/${id}`),
  createInvoice: (data) => request('/invoices', { method: 'POST', body: JSON.stringify(data) }),
  updateInvoice: (id, data) => request(`/invoices/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  confirmInvoice: (id) => request(`/invoices/${id}/confirm`, { method: 'POST' }),
  cancelInvoice: (id) => request(`/invoices/${id}/cancel`, { method: 'POST' }),
  deleteInvoice: (id) => request(`/invoices/${id}`, { method: 'DELETE' }),

  // Items
  getItems: (params = {}) => {
    const qs = new URLSearchParams(params).toString();
    return request(`/items${qs ? '?' + qs : ''}`);
  },
  getItem: (id) => request(`/items/${id}`),
  createItem: (data) => request('/items', { method: 'POST', body: JSON.stringify(data) }),
  updateItem: (id, data) => request(`/items/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  deleteItem: (id) => request(`/items/${id}`, { method: 'DELETE' }),

  // Transactions
  getTransactions: (params = {}) => {
    const qs = new URLSearchParams(params).toString();
    return request(`/transactions${qs ? '?' + qs : ''}`);
  },
  createTransaction: (data) => request('/transactions', { method: 'POST', body: JSON.stringify(data) }),
  updateTransaction: (id, data) => request(`/transactions/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  deleteTransaction: (id) => request(`/transactions/${id}`, { method: 'DELETE' }),

  // Balance
  getBalanceTracker: () => request('/balance/tracker'),
  createBalanceOverride: (data) => request('/balance/overrides', { method: 'POST', body: JSON.stringify(data) }),
  getBalanceOverrides: () => request('/balance/overrides'),

  // Reports
  getGSTR1: (params = {}) => { const qs = new URLSearchParams(params).toString(); return request(`/reports/gstr1${qs ? '?' + qs : ''}`); },
  getOutstanding: () => request('/reports/outstanding'),
  getLedgerStatement: (partyId, params = {}) => { const qs = new URLSearchParams(params).toString(); return request(`/reports/ledger/${partyId}${qs ? '?' + qs : ''}`); },
  getPnL: (params = {}) => { const qs = new URLSearchParams(params).toString(); return request(`/reports/pnl${qs ? '?' + qs : ''}`); },

  // Audit
  getAuditLog: (params = {}) => { const qs = new URLSearchParams(params).toString(); return request(`/audit${qs ? '?' + qs : ''}`); },

  // Settings
  getSettings: () => request('/settings'),
  updateSettings: (data) => request('/settings', { method: 'PUT', body: JSON.stringify(data) }),

  // Exports
  getExportData: (type, params = {}) => { const qs = new URLSearchParams(params).toString(); return request(`/exports/${type}${qs ? '?' + qs : ''}`); },
};
