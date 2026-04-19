import { z } from 'zod';

// ── Party Schema ────────────────────────────────────────────
export const partySchema = z.object({
  party_name: z.string().min(1, 'Party name is required'),
  party_type: z.enum(['Vendor', 'Customer', 'Both']),
  gstin: z.string().optional().nullable(),
  state: z.string().optional().nullable(),
  state_code: z.string().optional().nullable(),
  phone: z.string().optional().nullable(),
  address: z.string().optional().nullable(),
  notes: z.string().optional().nullable(),
  opening_balance: z.number().int().default(0),
  credit_limit: z.number().int().default(0),
});

// ── Item Schema ─────────────────────────────────────────────
export const itemSchema = z.object({
  item_name: z.string().min(1, 'Item name is required'),
  hsn_code: z.string().optional().nullable(),
  unit: z.string().default('PCS'),
  purchase_rate: z.number().int().min(0).default(0),
  sale_rate: z.number().int().min(0).default(0),
  gst_rate: z.number().int().refine(v => [0, 5, 12, 18, 28].includes(v), {
    message: 'GST rate must be 0, 5, 12, 18, or 28'
  }).default(18),
  stock_qty: z.number().int().default(0),
  low_stock_threshold: z.number().int().default(0),
  is_service: z.number().int().min(0).max(1).default(0),
});

// ── Invoice Line Item Schema ────────────────────────────────
export const invoiceLineSchema = z.object({
  item_id: z.number().int().optional().nullable(),
  description: z.string().min(1, 'Description is required'),
  hsn_code: z.string().optional().nullable(),
  qty: z.number().int().positive('Quantity must be > 0'),
  unit: z.string().default('PCS'),
  rate: z.number().int().min(0),
  discount_type: z.enum(['percent', 'flat']).default('percent'),
  discount_value: z.number().int().min(0).default(0),
  gst_rate: z.number().int().refine(v => [0, 5, 12, 18, 28].includes(v), {
    message: 'GST rate must be 0, 5, 12, 18, or 28'
  }).default(18),
});

// ── Invoice Schema ──────────────────────────────────────────
export const invoiceSchema = z.object({
  party_id: z.number().int().positive(),
  invoice_date: z.string().min(1, 'Invoice date is required'),
  invoice_type: z.enum(['Sale', 'Purchase']),
  place_of_supply: z.string().optional().nullable(),
  remarks: z.string().optional().nullable(),
  line_items: z.array(invoiceLineSchema).min(1, 'At least one line item is required'),
});

// ── Transaction Schema ──────────────────────────────────────
export const transactionSchema = z.object({
  txn_date: z.string().min(1, 'Transaction date is required'),
  txn_type: z.enum(['Payment Made', 'Receipt', 'Expense', 'Salary']),
  category: z.string().min(1, 'Category is required'),
  party_id: z.number().int().optional().nullable(),
  linked_invoice_id: z.number().int().optional().nullable(),
  amount: z.number().int().positive('Amount must be > 0'),
  remarks: z.string().optional().nullable(),
});

// ── Balance Override Schema ─────────────────────────────────
export const balanceOverrideSchema = z.object({
  party_id: z.number().int().positive(),
  override_amount: z.number().int(),
  reason: z.string().min(1, 'Reason is required for balance overrides'),
});

// ── Company/Settings Schema ─────────────────────────────────
export const companySchema = z.object({
  name: z.string().optional(),
  address: z.string().optional().nullable(),
  gstin: z.string().optional().nullable(),
  phone: z.string().optional().nullable(),
  email: z.string().optional().nullable(),
  state: z.string().optional(),
  state_code: z.string().optional(),
  bank_name: z.string().optional().nullable(),
  bank_account: z.string().optional().nullable(),
  bank_ifsc: z.string().optional().nullable(),
  fy_start: z.string().optional(),
  invoice_prefix: z.string().optional(),
  terms: z.string().optional().nullable(),
  logo_base64: z.string().optional().nullable(),
  app_pin: z.string().optional(),
  negative_stock_mode: z.enum(['warn', 'block']).optional(),
});

// ── Validation Middleware ───────────────────────────────────
export function validateRequest(schema) {
  return (req, res, next) => {
    const result = schema.safeParse(req.body);
    if (!result.success) {
      return res.status(400).json({
        success: false,
        error: 'Validation failed',
        details: result.error.flatten().fieldErrors
      });
    }
    req.body = result.data;
    next();
  };
}
