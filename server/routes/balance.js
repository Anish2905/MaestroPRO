import { Router } from 'express';
import { queryAll, queryOne, runSql, audit } from '../db.js';
import { balanceOverrideSchema, validateRequest } from '../validators.js';

const router = Router();

// POST /api/v1/balance/overrides — create balance override
router.post('/overrides', validateRequest(balanceOverrideSchema), async (req, res) => {
  const d = req.body;
  try {
    const party = await queryOne('SELECT * FROM parties WHERE party_id = ? AND is_deleted = 0', [d.party_id]);
    if (!party) return res.status(404).json({ success: false, error: 'Party not found' });

    const r = await runSql(
      `INSERT INTO balance_overrides (party_id, override_amount, reason) VALUES (?, ?, ?)`,
      [d.party_id, d.override_amount, d.reason]
    );
    await audit('OVERRIDE', 'balance_overrides', r.lastInsertRowid, null, d,
      `Balance override for ${party.party_name}: ₹${(d.override_amount / 100).toFixed(2)} — ${d.reason}`);
    res.json({ success: true, data: { override_id: r.lastInsertRowid } });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// GET /api/v1/balance/overrides — list overrides
router.get('/overrides', async (req, res) => {
  try {
    const overrides = await queryAll(`
      SELECT bo.*, p.party_name FROM balance_overrides bo
      JOIN parties p ON bo.party_id = p.party_id
      WHERE bo.is_deleted = 0 ORDER BY bo.created_at DESC
    `);
    res.json({ success: true, data: overrides });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// GET /api/v1/balance/tracker — balance tracker data (To Pay / To Get)
router.get('/tracker', async (req, res) => {
  try {
    const parties = await queryAll(`
      SELECT p.*,
        COALESCE((SELECT SUM(i.total_amount) FROM invoices i WHERE i.party_id = p.party_id AND i.invoice_type = 'Sale' AND i.status = 'Confirmed' AND i.is_deleted = 0), 0) as sale_total,
        COALESCE((SELECT SUM(i.total_amount) FROM invoices i WHERE i.party_id = p.party_id AND i.invoice_type = 'Purchase' AND i.status = 'Confirmed' AND i.is_deleted = 0), 0) as purchase_total,
        COALESCE((SELECT SUM(t.amount) FROM transactions t WHERE t.party_id = p.party_id AND t.txn_type = 'Receipt' AND t.is_deleted = 0), 0) as receipt_total,
        COALESCE((SELECT SUM(t.amount) FROM transactions t WHERE t.party_id = p.party_id AND t.txn_type = 'Payment Made' AND t.is_deleted = 0), 0) as payment_total,
        COALESCE((SELECT SUM(bo.override_amount) FROM balance_overrides bo WHERE bo.party_id = p.party_id AND bo.is_deleted = 0), 0) as override_total
      FROM parties p WHERE p.is_deleted = 0 ORDER BY p.party_name ASC
    `);

    const toPay = [];
    const toGet = [];

    for (const p of parties) {
      if (p.party_type === 'Customer' || p.party_type === 'Both') {
        const bal = Number(p.sale_total) + Number(p.opening_balance) - Number(p.receipt_total) - Number(p.override_total);
        if (bal > 0) toGet.push({ ...p, balance: bal, total_billed: Number(p.sale_total) || 1, total_paid: Number(p.receipt_total) });
      }
      if (p.party_type === 'Vendor' || p.party_type === 'Both') {
        const bal = Number(p.purchase_total) + Number(p.opening_balance) - Number(p.payment_total) - Number(p.override_total);
        if (bal > 0) toPay.push({ ...p, balance: bal, total_billed: Number(p.purchase_total) || 1, total_paid: Number(p.payment_total) });
      }
    }

    toPay.sort((a, b) => b.balance - a.balance);
    toGet.sort((a, b) => b.balance - a.balance);

    res.json({ success: true, data: { toPay, toGet } });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

export default router;
