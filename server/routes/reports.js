import { Router } from 'express';
import { queryAll, queryOne } from '../db.js';

const router = Router();

// GET /api/v1/reports/gstr1 — GSTR-1 summary
router.get('/gstr1', async (req, res) => {
  const { date_from, date_to } = req.query;
  try {
    let where = `i.invoice_type = 'Sale' AND i.status = 'Confirmed' AND i.is_deleted = 0`;
    const args = [];
    if (date_from) { where += ' AND i.invoice_date >= ?'; args.push(date_from); }
    if (date_to) { where += ' AND i.invoice_date <= ?'; args.push(date_to); }

    // B2B — invoices to registered parties (with GSTIN)
    const b2b = await queryAll(`
      SELECT i.*, p.party_name, p.gstin, p.state as party_state
      FROM invoices i JOIN parties p ON i.party_id = p.party_id
      WHERE ${where} AND p.gstin IS NOT NULL AND p.gstin != ''
      ORDER BY i.invoice_date
    `, args);

    // B2C — invoices to unregistered parties
    const b2c = await queryAll(`
      SELECT i.*, p.party_name, p.state as party_state
      FROM invoices i JOIN parties p ON i.party_id = p.party_id
      WHERE ${where} AND (p.gstin IS NULL OR p.gstin = '')
      ORDER BY i.invoice_date
    `, args);

    // HSN Summary
    const hsnSummary = await queryAll(`
      SELECT ii.hsn_code, ii.gst_rate,
        SUM(ii.taxable_amount) as taxable_value,
        SUM(ii.cgst_amount) as cgst, SUM(ii.sgst_amount) as sgst, SUM(ii.igst_amount) as igst,
        SUM(ii.qty) as total_qty
      FROM invoice_items ii JOIN invoices i ON ii.invoice_id = i.invoice_id
      WHERE ${where.replace(/i\./g, 'i.')}
      GROUP BY ii.hsn_code, ii.gst_rate ORDER BY ii.hsn_code
    `, args);

    res.json({ success: true, data: { b2b, b2c, hsnSummary } });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// GET /api/v1/reports/outstanding — ageing analysis
router.get('/outstanding', async (req, res) => {
  try {
    const parties = await queryAll(`
      SELECT p.party_id, p.party_name, p.party_type, p.opening_balance,
        COALESCE((SELECT SUM(i.total_amount) FROM invoices i WHERE i.party_id = p.party_id AND i.status = 'Confirmed' AND i.is_deleted = 0), 0) as total_billed,
        COALESCE((SELECT SUM(t.amount) FROM transactions t WHERE t.party_id = p.party_id AND t.txn_type IN ('Receipt','Payment Made') AND t.is_deleted = 0), 0) as total_paid,
        COALESCE((SELECT SUM(bo.override_amount) FROM balance_overrides bo WHERE bo.party_id = p.party_id AND bo.is_deleted = 0), 0) as total_overrides
      FROM parties p WHERE p.is_deleted = 0
    `);

    const now = new Date();
    const result = [];

    for (const p of parties) {
      const balance = Number(p.total_billed) + Number(p.opening_balance) - Number(p.total_paid) - Number(p.total_overrides);
      if (Math.abs(balance) < 100) continue; // ignore balances < ₹1

      // Get oldest unpaid invoice date for ageing
      const oldest = await queryOne(`
        SELECT MIN(invoice_date) as oldest_date FROM invoices
        WHERE party_id = ? AND status = 'Confirmed' AND is_deleted = 0
      `, [p.party_id]);

      let ageingDays = 0;
      let bucket = '0-30';
      if (oldest?.oldest_date) {
        ageingDays = Math.floor((now - new Date(oldest.oldest_date)) / 86400000);
        if (ageingDays <= 30) bucket = '0-30';
        else if (ageingDays <= 60) bucket = '31-60';
        else if (ageingDays <= 90) bucket = '61-90';
        else bucket = '90+';
      }

      result.push({ ...p, balance, ageingDays, bucket });
    }

    result.sort((a, b) => Math.abs(b.balance) - Math.abs(a.balance));
    res.json({ success: true, data: result });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// GET /api/v1/reports/ledger/:partyId — party statement
router.get('/ledger/:partyId', async (req, res) => {
  const { date_from, date_to } = req.query;
  try {
    const party = await queryOne('SELECT * FROM parties WHERE party_id = ? AND is_deleted = 0', [req.params.partyId]);
    if (!party) return res.status(404).json({ success: false, error: 'Party not found' });

    let dateFilter = '';
    const dateArgs = [];
    if (date_from) { dateFilter += ' AND date >= ?'; dateArgs.push(date_from); }
    if (date_to) { dateFilter += ' AND date <= ?'; dateArgs.push(date_to); }

    // Combine invoices and transactions into a single ledger
    const entries = await queryAll(`
      SELECT invoice_date as date, 'Invoice' as entry_type, invoice_number as ref,
             invoice_type as sub_type, total_amount as amount, status, remarks
      FROM invoices WHERE party_id = ? AND is_deleted = 0 AND status != 'Cancelled' ${dateFilter.replace(/date/g, 'invoice_date')}
      UNION ALL
      SELECT txn_date as date, 'Transaction' as entry_type, CAST(txn_id AS TEXT) as ref,
             txn_type as sub_type, amount, '' as status, remarks
      FROM transactions WHERE party_id = ? AND is_deleted = 0 ${dateFilter.replace(/date/g, 'txn_date')}
      UNION ALL
      SELECT created_at as date, 'Override' as entry_type, CAST(override_id AS TEXT) as ref,
             'Override' as sub_type, override_amount as amount, '' as status, reason as remarks
      FROM balance_overrides WHERE party_id = ? AND is_deleted = 0 ${dateFilter.replace(/date/g, 'created_at')}
      ORDER BY date ASC
    `, [req.params.partyId, ...dateArgs, req.params.partyId, ...dateArgs, req.params.partyId, ...dateArgs]);

    // Running balance
    let running = Number(party.opening_balance);
    const ledger = entries.map(e => {
      const amt = Number(e.amount);
      if (e.sub_type === 'Sale' || e.sub_type === 'Purchase') running += amt;
      else if (e.sub_type === 'Receipt' || e.sub_type === 'Payment Made') running -= amt;
      else if (e.sub_type === 'Override') running -= amt;
      return { ...e, running_balance: running };
    });

    res.json({ success: true, data: { party, opening_balance: Number(party.opening_balance), ledger, closing_balance: running } });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// GET /api/v1/reports/pnl — basic P&L
router.get('/pnl', async (req, res) => {
  const { date_from, date_to } = req.query;
  try {
    let dateFilter = '';
    const args = [];
    if (date_from) { dateFilter += ' AND invoice_date >= ?'; args.push(date_from); }
    if (date_to) { dateFilter += ' AND invoice_date <= ?'; args.push(date_to); }

    const sales = await queryOne(`SELECT COALESCE(SUM(subtotal), 0) as total FROM invoices WHERE invoice_type = 'Sale' AND status = 'Confirmed' AND is_deleted = 0 ${dateFilter}`, args);
    const purchases = await queryOne(`SELECT COALESCE(SUM(subtotal), 0) as total FROM invoices WHERE invoice_type = 'Purchase' AND status = 'Confirmed' AND is_deleted = 0 ${dateFilter}`, args);

    let expFilter = '';
    const expArgs = [];
    if (date_from) { expFilter += ' AND txn_date >= ?'; expArgs.push(date_from); }
    if (date_to) { expFilter += ' AND txn_date <= ?'; expArgs.push(date_to); }

    const expenses = await queryOne(`SELECT COALESCE(SUM(amount), 0) as total FROM transactions WHERE txn_type IN ('Expense','Salary') AND is_deleted = 0 ${expFilter}`, expArgs);

    const revenue = Number(sales?.total || 0);
    const cogs = Number(purchases?.total || 0);
    const expenseTotal = Number(expenses?.total || 0);
    const grossProfit = revenue - cogs;
    const netProfit = grossProfit - expenseTotal;

    res.json({
      success: true,
      data: { revenue, cogs, grossProfit, expenses: expenseTotal, netProfit }
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

export default router;
