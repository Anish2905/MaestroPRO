import { Router } from 'express';
import { queryAll, queryOne } from '../db.js';

const router = Router();

// GET /api/v1/dashboard — summary metrics + recent activity + top outstanding
router.get('/', async (req, res) => {
  try {
    // ── Metrics ──
    // To Get = SUM(sale invoices confirmed) + opening_balance(customers) - SUM(receipts from customers) - SUM(overrides for customers)
    const customers = await queryAll(`
      SELECT p.party_id, p.party_name, p.opening_balance, p.party_type,
        COALESCE((SELECT SUM(i.total_amount) FROM invoices i WHERE i.party_id = p.party_id AND i.invoice_type = 'Sale' AND i.status = 'Confirmed' AND i.is_deleted = 0), 0) as total_billed,
        COALESCE((SELECT SUM(t.amount) FROM transactions t WHERE t.party_id = p.party_id AND t.txn_type = 'Receipt' AND t.is_deleted = 0), 0) as total_received,
        COALESCE((SELECT SUM(bo.override_amount) FROM balance_overrides bo WHERE bo.party_id = p.party_id AND bo.is_deleted = 0), 0) as total_overrides
      FROM parties p WHERE p.is_deleted = 0 AND p.party_type IN ('Customer', 'Both')
    `);

    const vendors = await queryAll(`
      SELECT p.party_id, p.party_name, p.opening_balance, p.party_type,
        COALESCE((SELECT SUM(i.total_amount) FROM invoices i WHERE i.party_id = p.party_id AND i.invoice_type = 'Purchase' AND i.status = 'Confirmed' AND i.is_deleted = 0), 0) as total_billed,
        COALESCE((SELECT SUM(t.amount) FROM transactions t WHERE t.party_id = p.party_id AND t.txn_type = 'Payment Made' AND t.is_deleted = 0), 0) as total_paid,
        COALESCE((SELECT SUM(bo.override_amount) FROM balance_overrides bo WHERE bo.party_id = p.party_id AND bo.is_deleted = 0), 0) as total_overrides
      FROM parties p WHERE p.is_deleted = 0 AND p.party_type IN ('Vendor', 'Both')
    `);

    let toGet = 0, toPay = 0;
    const outstandingList = [];

    for (const c of customers) {
      const bal = Number(c.total_billed) + Number(c.opening_balance) - Number(c.total_received) - Number(c.total_overrides);
      if (bal > 0) {
        toGet += bal;
        outstandingList.push({ ...c, balance: bal, type: 'customer' });
      }
    }

    for (const v of vendors) {
      const bal = Number(v.total_billed) + Number(v.opening_balance) - Number(v.total_paid) - Number(v.total_overrides);
      if (bal > 0) {
        toPay += bal;
      }
    }

    // This month sales
    const now = new Date();
    const monthStart = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`;
    const salesRow = await queryOne(`
      SELECT COALESCE(SUM(total_amount), 0) as total FROM invoices
      WHERE invoice_type = 'Sale' AND status = 'Confirmed' AND is_deleted = 0 AND invoice_date >= ?
    `, [monthStart]);

    const netBalance = toGet - toPay;

    // ── Recent Activity ──
    const recentActivity = await queryAll(`
      SELECT log_id, action_type, table_affected, record_id, remarks, changed_at,
        CASE
          WHEN action_type = 'INSERT' THEN 'green'
          WHEN action_type = 'UPDATE' THEN 'amber'
          WHEN action_type = 'DELETE' THEN 'red'
          ELSE 'purple'
        END as icon
      FROM audit_log ORDER BY changed_at DESC LIMIT 10
    `);

    // ── Top Outstanding ──
    outstandingList.sort((a, b) => b.balance - a.balance);
    const topOutstanding = outstandingList.slice(0, 5);

    // ── Invoice Alerts (overdue — older than 30 days, unpaid) ──
    const thirtyDaysAgo = new Date(Date.now() - 30 * 86400000).toISOString().split('T')[0];
    const overdueInvoices = await queryAll(`
      SELECT i.invoice_id, i.invoice_number, i.invoice_date, i.total_amount, i.invoice_type, p.party_name
      FROM invoices i JOIN parties p ON i.party_id = p.party_id
      WHERE i.status = 'Confirmed' AND i.is_deleted = 0 AND i.invoice_date < ?
      ORDER BY i.invoice_date ASC LIMIT 5
    `, [thirtyDaysAgo]);

    res.json({
      success: true,
      data: {
        metrics: {
          toGet,
          toPay,
          netBalance,
          thisMonthSales: Number(salesRow?.total || 0)
        },
        recentActivity: recentActivity.map(a => ({
          ...a,
          description: a.remarks || `${a.action_type} on ${a.table_affected} #${a.record_id}`
        })),
        topOutstanding,
        overdueInvoices
      }
    });
  } catch (err) {
    console.error('Dashboard error:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

export default router;
