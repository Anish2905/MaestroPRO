// ── Formatting Utilities ────────────────────────────────────
// All display formatting in one place. Business logic uses paise integers.

/**
 * Format paise to ₹ currency string
 * @param {number} paise — integer in paise (100 = ₹1.00)
 * @returns {string} e.g. "₹1,500.00"
 */
export function formatCurrency(paise) {
  if (paise == null || isNaN(paise)) return '₹0.00';
  const rupees = paise / 100;
  return '₹' + rupees.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

/**
 * Format paise to plain number (no ₹ symbol)
 */
export function formatAmount(paise) {
  if (paise == null || isNaN(paise)) return '0.00';
  const rupees = paise / 100;
  return rupees.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

/**
 * Parse rupee input string to paise integer
 * @param {string|number} value — e.g. "1500.50" or 1500.50
 * @returns {number} paise integer
 */
export function parseToPaise(value) {
  if (value == null || value === '') return 0;
  const num = typeof value === 'string' ? parseFloat(value.replace(/[₹,\s]/g, '')) : value;
  return Math.round(num * 100);
}

/**
 * Format quantity from ×1000 integer to display string
 * @param {number} qtyX1000 — e.g. 1500 = 1.5 units
 */
export function formatQty(qtyX1000) {
  if (qtyX1000 == null) return '0';
  const qty = qtyX1000 / 1000;
  // Remove trailing zeros
  return qty % 1 === 0 ? qty.toString() : qty.toFixed(3).replace(/0+$/, '').replace(/\.$/, '');
}

/**
 * Parse quantity input to ×1000 integer
 */
export function parseQty(value) {
  if (value == null || value === '') return 0;
  const num = typeof value === 'string' ? parseFloat(value) : value;
  return Math.round(num * 1000);
}

/**
 * Format ISO date string to DD/MM/YYYY
 */
export function formatDate(dateStr) {
  if (!dateStr) return '—';
  try {
    const d = new Date(dateStr.replace(' ', 'T'));
    if (isNaN(d.getTime())) return dateStr;
    const dd = String(d.getDate()).padStart(2, '0');
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const yyyy = d.getFullYear();
    return `${dd}/${mm}/${yyyy}`;
  } catch {
    return dateStr;
  }
}

/**
 * Format to YYYY-MM-DD (for input[type=date])
 */
export function toDateInput(dateStr) {
  if (!dateStr) return '';
  try {
    const d = new Date(dateStr.replace(' ', 'T'));
    if (isNaN(d.getTime())) return '';
    return d.toISOString().split('T')[0];
  } catch {
    return '';
  }
}

/**
 * Get today as YYYY-MM-DD
 */
export function today() {
  return new Date().toISOString().split('T')[0];
}

/**
 * Relative time string (e.g. "2 hours ago")
 */
export function getRelativeTime(dateStr) {
  if (!dateStr) return '';
  try {
    const d = new Date(dateStr.replace(' ', 'T'));
    const now = new Date();
    const sec = Math.floor((now - d) / 1000);
    if (sec < 60) return 'just now';
    if (sec < 3600) return `${Math.floor(sec / 60)}m ago`;
    if (sec < 86400) return `${Math.floor(sec / 3600)}h ago`;
    if (sec < 2592000) return `${Math.floor(sec / 86400)}d ago`;
    return formatDate(dateStr);
  } catch {
    return '';
  }
}

/**
 * Get badge class for transaction/invoice type
 */
export function getTypeBadgeClass(type) {
  const map = {
    'Payment Made': 'badge-red',
    'Receipt': 'badge-green',
    'Expense': 'badge-amber',
    'Salary': 'badge-amber',
    'Sale': 'badge-blue',
    'Purchase': 'badge-red',
    'INSERT': 'badge-green',
    'UPDATE': 'badge-amber',
    'DELETE': 'badge-red',
    'OVERRIDE': 'badge-purple',
    'Draft': 'badge-muted',
    'Confirmed': 'badge-green',
    'Cancelled': 'badge-red',
    'Vendor': 'badge-red',
    'Customer': 'badge-green',
    'Both': 'badge-blue',
    'Partial': 'badge-amber',
    'Cleared': 'badge-green',
    'Overdue': 'badge-red',
  };
  return map[type] || 'badge-muted';
}

/**
 * Get financial year string from date
 * Indian FY runs April 1 – March 31
 * e.g. 2025-06-15 → "2526"
 */
export function getFYFromDate(dateStr) {
  const d = new Date(dateStr);
  const month = d.getMonth(); // 0-indexed
  const year = d.getFullYear();
  const fyStart = month >= 3 ? year : year - 1; // April = month 3
  const fyEnd = fyStart + 1;
  return `${String(fyStart).slice(2)}${String(fyEnd).slice(2)}`;
}

/**
 * Indian states list with codes for dropdowns
 */
export const INDIAN_STATES = [
  { code: '01', name: 'Jammu & Kashmir' },
  { code: '02', name: 'Himachal Pradesh' },
  { code: '03', name: 'Punjab' },
  { code: '04', name: 'Chandigarh' },
  { code: '05', name: 'Uttarakhand' },
  { code: '06', name: 'Haryana' },
  { code: '07', name: 'Delhi' },
  { code: '08', name: 'Rajasthan' },
  { code: '09', name: 'Uttar Pradesh' },
  { code: '10', name: 'Bihar' },
  { code: '11', name: 'Sikkim' },
  { code: '12', name: 'Arunachal Pradesh' },
  { code: '13', name: 'Nagaland' },
  { code: '14', name: 'Manipur' },
  { code: '15', name: 'Mizoram' },
  { code: '16', name: 'Tripura' },
  { code: '17', name: 'Meghalaya' },
  { code: '18', name: 'Assam' },
  { code: '19', name: 'West Bengal' },
  { code: '20', name: 'Jharkhand' },
  { code: '21', name: 'Odisha' },
  { code: '22', name: 'Chhattisgarh' },
  { code: '23', name: 'Madhya Pradesh' },
  { code: '24', name: 'Gujarat' },
  { code: '25', name: 'Daman & Diu' },
  { code: '26', name: 'Dadra & Nagar Haveli' },
  { code: '27', name: 'Maharashtra' },
  { code: '29', name: 'Karnataka' },
  { code: '30', name: 'Goa' },
  { code: '31', name: 'Lakshadweep' },
  { code: '32', name: 'Kerala' },
  { code: '33', name: 'Tamil Nadu' },
  { code: '34', name: 'Puducherry' },
  { code: '35', name: 'Andaman & Nicobar' },
  { code: '36', name: 'Telangana' },
  { code: '37', name: 'Andhra Pradesh' },
];

/** GST rate options for dropdowns */
export const GST_RATES = [0, 5, 12, 18, 28];

/** Common units */
export const UNITS = ['PCS', 'KG', 'MTR', 'LTR', 'SQM', 'NOS', 'SET', 'BOX', 'BAG', 'TON', 'QTL', 'DOZ', 'PAIR', 'ROLL'];
