import { Router } from 'express';
import { queryAll, queryOne } from '../db.js';

const router = Router();

// GET /api/v1/exports/:type — generate export data
// Actual XLS generation happens client-side with SheetJS
// This endpoint provides the data in a structured format
router.get('/:type', async (req, res) => {
  const { type } = req.params;
  const { date_from, date_to, party_id } = req.query;

  try {
    let dateFilter = '';
    const dateArgs = [];
    if (date_from) { dateFilter += ' AND date_col >= ?'; dateArgs.push(date_from); }
    if (date_to) { dateFilter += ' AND date_col <= ?'; dateArgs.push(date_to); }

    switch (type) {
      case 'party-ledger': {
        const parties = await queryAll(`
          SELECT p.*,
            COALESCE((SELECT SUM(i.total_amount) FROM invoices i WHERE i.party_id = p.party_id AND i.invoice_type = 'Sale' AND i.status = 'Confirmed' AND i.is_deleted = 0), 0) as sale_total,
            COALESCE((SELECT SUM(i.total_amount) FROM invoices i WHERE i.party_id = p.party_id AND i.invoice_type = 'Purchase' AND i.status = 'Confirmed' AND i.is_deleted = 0), 0) as purchase_total,
            COALESCE((SELECT SUM(t.amount) FROM transactions t WHERE t.party_id = p.party_id AND t.txn_type = 'Receipt' AND t.is_deleted = 0), 0) as receipt_total,
            COALESCE((SELECT SUM(t.amount) FROM transactions t WHERE t.party_id = p.party_id AND t.txn_type = 'Payment Made' AND t.is_deleted = 0), 0) as payment_total
          FROM parties p WHERE p.is_deleted = 0 ORDER BY p.party_name
        `);
        return res.json({ success: true, data: parties, exportType: 'party-ledger' });
      }

      case 'invoice-register': {
        const filter = 'i.is_deleted = 0' + (date_from ? ' AND i.invoice_date >= ?' : '') + (date_to ? ' AND i.invoice_date <= ?' : '');
        const args = [...(date_from ? [date_from] : []), ...(date_to ? [date_to] : [])];
        const invoices = await queryAll(`
          SELECT i.*, p.party_name FROM invoices i JOIN parties p ON i.party_id = p.party_id
          WHERE ${filter} ORDER BY i.invoice_date DESC
        `, args);
        return res.json({ success: true, data: invoices, exportType: 'invoice-register' });
      }

      case 'transaction-log': {
        const filter = 't.is_deleted = 0' + (date_from ? ' AND t.txn_date >= ?' : '') + (date_to ? ' AND t.txn_date <= ?' : '');
        const args = [...(date_from ? [date_from] : []), ...(date_to ? [date_to] : [])];
        const txns = await queryAll(`
          SELECT t.*, p.party_name FROM transactions t LEFT JOIN parties p ON t.party_id = p.party_id
          WHERE ${filter} ORDER BY t.txn_date DESC
        `, args);
        return res.json({ success: true, data: txns, exportType: 'transaction-log' });
      }

      case 'outstanding': {
        const parties = await queryAll(`
          SELECT p.party_id, p.party_name, p.party_type, p.opening_balance,
            COALESCE((SELECT SUM(i.total_amount) FROM invoices i WHERE i.party_id = p.party_id AND i.status = 'Confirmed' AND i.is_deleted = 0), 0) as total_billed,
            COALESCE((SELECT SUM(t.amount) FROM transactions t WHERE t.party_id = p.party_id AND t.txn_type IN ('Receipt','Payment Made') AND t.is_deleted = 0), 0) as total_paid
          FROM parties p WHERE p.is_deleted = 0
        `);
        return res.json({ success: true, data: parties, exportType: 'outstanding' });
      }

      case 'party-statement': {
        if (!party_id) return res.status(400).json({ success: false, error: 'party_id required' });
        const party = await queryOne('SELECT * FROM parties WHERE party_id = ?', [party_id]);
        const entries = await queryAll(`
          SELECT invoice_date as date, 'Invoice' as type, invoice_number as ref, invoice_type as sub_type, total_amount as amount
          FROM invoices WHERE party_id = ? AND is_deleted = 0 AND status != 'Cancelled'
          UNION ALL
          SELECT txn_date, 'Transaction', CAST(txn_id AS TEXT), txn_type, amount
          FROM transactions WHERE party_id = ? AND is_deleted = 0
          ORDER BY date ASC
        `, [party_id, party_id]);
        return res.json({ success: true, data: { party, entries }, exportType: 'party-statement' });
      }

      case 'full-export': {
        const parties = await queryAll('SELECT * FROM parties WHERE is_deleted = 0');
        const invoices = await queryAll('SELECT i.*, p.party_name FROM invoices i JOIN parties p ON i.party_id = p.party_id WHERE i.is_deleted = 0');
        const txns = await queryAll('SELECT t.*, p.party_name FROM transactions t LEFT JOIN parties p ON t.party_id = p.party_id WHERE t.is_deleted = 0');
        const items = await queryAll('SELECT * FROM items WHERE is_deleted = 0');
        return res.json({ success: true, data: { parties, invoices, transactions: txns, items }, exportType: 'full-export' });
      }

      default:
        return res.status(400).json({ success: false, error: `Unknown export type: ${type}` });
    }
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

export default router;
