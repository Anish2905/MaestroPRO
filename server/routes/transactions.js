import { Router } from 'express';
import { queryAll, queryOne, runSql, audit } from '../db.js';
import { transactionSchema, validateRequest } from '../validators.js';

const router = Router();

// GET /api/v1/transactions — list (filterable)
router.get('/', async (req, res) => {
  const { party_id, txn_type, category, date_from, date_to, page = 1, limit = 50 } = req.query;
  try {
    let where = 't.is_deleted = 0';
    const args = [];

    if (party_id) { where += ' AND t.party_id = ?'; args.push(party_id); }
    if (txn_type) { where += ' AND t.txn_type = ?'; args.push(txn_type); }
    if (category) { where += ' AND t.category = ?'; args.push(category); }
    if (date_from) { where += ' AND t.txn_date >= ?'; args.push(date_from); }
    if (date_to) { where += ' AND t.txn_date <= ?'; args.push(date_to); }

    const offset = (Number(page) - 1) * Number(limit);

    const txns = await queryAll(`
      SELECT t.*, p.party_name
      FROM transactions t LEFT JOIN parties p ON t.party_id = p.party_id
      WHERE ${where} ORDER BY t.txn_date DESC, t.txn_id DESC
      LIMIT ? OFFSET ?
    `, [...args, Number(limit), offset]);

    const countRow = await queryOne(`SELECT COUNT(*) as total FROM transactions t WHERE ${where}`, args);

    // Summary
    const summaryRows = await queryAll(`
      SELECT txn_type, SUM(amount) as total FROM transactions t WHERE ${where} GROUP BY txn_type
    `, args);

    const summary = { totalOutgoing: 0, totalIncoming: 0 };
    for (const r of summaryRows) {
      if (r.txn_type === 'Payment Made' || r.txn_type === 'Expense' || r.txn_type === 'Salary') {
        summary.totalOutgoing += Number(r.total);
      } else if (r.txn_type === 'Receipt') {
        summary.totalIncoming += Number(r.total);
      }
    }

    res.json({ success: true, data: txns, total: Number(countRow?.total || 0), summary });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/v1/transactions — create
router.post('/', validateRequest(transactionSchema), async (req, res) => {
  const d = req.body;
  try {
    const r = await runSql(
      `INSERT INTO transactions (txn_date, txn_type, category, party_id, linked_invoice_id, amount, remarks)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [d.txn_date, d.txn_type, d.category, d.party_id, d.linked_invoice_id, d.amount, d.remarks]
    );
    await audit('INSERT', 'transactions', r.lastInsertRowid, null, d, `Created ${d.txn_type}: ₹${(d.amount / 100).toFixed(2)}`);
    res.json({ success: true, data: { txn_id: r.lastInsertRowid } });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// PUT /api/v1/transactions/:id
router.put('/:id', validateRequest(transactionSchema), async (req, res) => {
  const d = req.body;
  try {
    const old = await queryOne('SELECT * FROM transactions WHERE txn_id = ? AND is_deleted = 0', [req.params.id]);
    if (!old) return res.status(404).json({ success: false, error: 'Transaction not found' });

    await runSql(
      `UPDATE transactions SET txn_date=?, txn_type=?, category=?, party_id=?, linked_invoice_id=?,
       amount=?, remarks=?, updated_at=datetime('now') WHERE txn_id=?`,
      [d.txn_date, d.txn_type, d.category, d.party_id, d.linked_invoice_id, d.amount, d.remarks, req.params.id]
    );
    await audit('UPDATE', 'transactions', req.params.id, old, d, `Updated ${d.txn_type}`);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// DELETE /api/v1/transactions/:id
router.delete('/:id', async (req, res) => {
  try {
    const old = await queryOne('SELECT * FROM transactions WHERE txn_id = ? AND is_deleted = 0', [req.params.id]);
    if (!old) return res.status(404).json({ success: false, error: 'Transaction not found' });

    await runSql(`UPDATE transactions SET is_deleted=1, updated_at=datetime('now') WHERE txn_id=?`, [req.params.id]);
    await audit('DELETE', 'transactions', req.params.id, old, null, `Deleted ${old.txn_type}: ₹${(Number(old.amount) / 100).toFixed(2)}`);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

export default router;
