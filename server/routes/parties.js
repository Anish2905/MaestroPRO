import { Router } from 'express';
import { queryAll, queryOne, runSql, audit } from '../db.js';
import { partySchema, validateRequest } from '../validators.js';

const router = Router();

// GET /api/v1/parties — list all parties with computed balances
router.get('/', async (req, res) => {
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

    const result = parties.map(p => {
      let balance = 0;
      if (p.party_type === 'Customer') {
        balance = Number(p.sale_total) + Number(p.opening_balance) - Number(p.receipt_total) - Number(p.override_total);
      } else if (p.party_type === 'Vendor') {
        balance = Number(p.purchase_total) + Number(p.opening_balance) - Number(p.payment_total) - Number(p.override_total);
      } else {
        // Both
        const custBal = Number(p.sale_total) - Number(p.receipt_total);
        const vendBal = Number(p.purchase_total) - Number(p.payment_total);
        balance = custBal - vendBal + Number(p.opening_balance) - Number(p.override_total);
      }
      return { ...p, balance };
    });

    res.json({ success: true, data: result });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// GET /api/v1/parties/:id — single party with balance details
router.get('/:id', async (req, res) => {
  try {
    const party = await queryOne('SELECT * FROM parties WHERE party_id = ? AND is_deleted = 0', [req.params.id]);
    if (!party) return res.status(404).json({ success: false, error: 'Party not found' });

    const invoices = await queryAll(`
      SELECT * FROM invoices WHERE party_id = ? AND is_deleted = 0 ORDER BY invoice_date DESC
    `, [req.params.id]);

    const transactions = await queryAll(`
      SELECT * FROM transactions WHERE party_id = ? AND is_deleted = 0 ORDER BY txn_date DESC
    `, [req.params.id]);

    const overrides = await queryAll(`
      SELECT * FROM balance_overrides WHERE party_id = ? AND is_deleted = 0 ORDER BY created_at DESC
    `, [req.params.id]);

    // Compute balance
    const saleTot = invoices.filter(i => i.invoice_type === 'Sale' && i.status === 'Confirmed').reduce((s, i) => s + Number(i.total_amount), 0);
    const purchTot = invoices.filter(i => i.invoice_type === 'Purchase' && i.status === 'Confirmed').reduce((s, i) => s + Number(i.total_amount), 0);
    const receiptTot = transactions.filter(t => t.txn_type === 'Receipt').reduce((s, t) => s + Number(t.amount), 0);
    const paymentTot = transactions.filter(t => t.txn_type === 'Payment Made').reduce((s, t) => s + Number(t.amount), 0);
    const overrideTot = overrides.reduce((s, o) => s + Number(o.override_amount), 0);

    let balance = 0;
    if (party.party_type === 'Customer') {
      balance = saleTot + Number(party.opening_balance) - receiptTot - overrideTot;
    } else if (party.party_type === 'Vendor') {
      balance = purchTot + Number(party.opening_balance) - paymentTot - overrideTot;
    } else {
      balance = (saleTot - receiptTot) - (purchTot - paymentTot) + Number(party.opening_balance) - overrideTot;
    }

    res.json({
      success: true,
      data: {
        ...party,
        balance,
        stats: { saleTot, purchTot, receiptTot, paymentTot, overrideTot },
        invoices,
        transactions,
        overrides
      }
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/v1/parties — create party
router.post('/', validateRequest(partySchema), async (req, res) => {
  const d = req.body;
  try {
    const r = await runSql(
      `INSERT INTO parties (party_name, party_type, gstin, state, state_code, phone, address, notes, opening_balance, credit_limit)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [d.party_name, d.party_type, d.gstin, d.state, d.state_code, d.phone, d.address, d.notes, d.opening_balance, d.credit_limit]
    );
    await audit('INSERT', 'parties', r.lastInsertRowid, null, d, `Created party: ${d.party_name}`);
    res.json({ success: true, data: { party_id: r.lastInsertRowid } });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// PUT /api/v1/parties/:id — update party
router.put('/:id', validateRequest(partySchema), async (req, res) => {
  const { id } = req.params;
  const d = req.body;
  try {
    const old = await queryOne('SELECT * FROM parties WHERE party_id = ? AND is_deleted = 0', [id]);
    if (!old) return res.status(404).json({ success: false, error: 'Party not found' });

    await runSql(
      `UPDATE parties SET party_name=?, party_type=?, gstin=?, state=?, state_code=?, phone=?, address=?, notes=?, opening_balance=?, credit_limit=?, updated_at=datetime('now')
       WHERE party_id=?`,
      [d.party_name, d.party_type, d.gstin, d.state, d.state_code, d.phone, d.address, d.notes, d.opening_balance, d.credit_limit, id]
    );
    await audit('UPDATE', 'parties', id, old, d, `Updated party: ${d.party_name}`);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// DELETE /api/v1/parties/:id — soft delete with cascade
router.delete('/:id', async (req, res) => {
  const { id } = req.params;
  try {
    const old = await queryOne('SELECT * FROM parties WHERE party_id = ? AND is_deleted = 0', [id]);
    if (!old) return res.status(404).json({ success: false, error: 'Party not found' });

    // Cascade soft-delete
    await runSql(`UPDATE invoices SET is_deleted=1, updated_at=datetime('now') WHERE party_id=? AND is_deleted=0`, [id]);
    await runSql(`UPDATE transactions SET is_deleted=1, updated_at=datetime('now') WHERE party_id=? AND is_deleted=0`, [id]);
    await runSql(`UPDATE balance_overrides SET is_deleted=1 WHERE party_id=? AND is_deleted=0`, [id]);
    await runSql(`UPDATE parties SET is_deleted=1, updated_at=datetime('now') WHERE party_id=?`, [id]);

    await audit('DELETE', 'parties', id, old, null, `Deleted party: ${old.party_name} (cascade)`);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

export default router;
