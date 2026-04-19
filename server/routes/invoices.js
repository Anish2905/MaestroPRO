import { Router } from 'express';
import { queryAll, queryOne, runSql, audit, db } from '../db.js';
import { invoiceSchema, validateRequest } from '../validators.js';
import { calcLineItemTax, calcInvoiceTotals, getSupplyType, applyRoundOff, amountInWords, getHsnSummary } from '../../src/lib/tax.js';

const router = Router();

// Helper: generate next invoice number atomically
async function generateInvoiceNumber(tx) {
  const company = (await tx.execute('SELECT invoice_prefix, invoice_seq, fy_start FROM company WHERE company_id = 1')).rows[0];
  const prefix = company?.invoice_prefix || 'INV';
  const seq = Number(company?.invoice_seq || 1);

  // Calculate FY
  const now = new Date();
  const month = now.getMonth();
  const year = now.getFullYear();
  const fyStart = month >= 3 ? year : year - 1;
  const fyEnd = fyStart + 1;
  const fy = `${String(fyStart).slice(2)}${String(fyEnd).slice(2)}`;

  const invoiceNumber = `${prefix}-${fy}-${String(seq).padStart(3, '0')}`;

  // Increment seq
  await tx.execute({ sql: 'UPDATE company SET invoice_seq = ?, updated_at = datetime(\'now\') WHERE company_id = 1', args: [seq + 1] });

  return invoiceNumber;
}

// GET /api/v1/invoices — list invoices (filterable)
router.get('/', async (req, res) => {
  const { party_id, type, status, date_from, date_to, page = 1, limit = 50 } = req.query;
  try {
    let where = 'i.is_deleted = 0';
    const args = [];

    if (party_id) { where += ' AND i.party_id = ?'; args.push(party_id); }
    if (type) { where += ' AND i.invoice_type = ?'; args.push(type); }
    if (status) { where += ' AND i.status = ?'; args.push(status); }
    if (date_from) { where += ' AND i.invoice_date >= ?'; args.push(date_from); }
    if (date_to) { where += ' AND i.invoice_date <= ?'; args.push(date_to); }

    const offset = (Number(page) - 1) * Number(limit);

    const invoices = await queryAll(`
      SELECT i.*, p.party_name, p.gstin as party_gstin, p.state as party_state
      FROM invoices i JOIN parties p ON i.party_id = p.party_id
      WHERE ${where} ORDER BY i.invoice_date DESC, i.invoice_id DESC
      LIMIT ? OFFSET ?
    `, [...args, Number(limit), offset]);

    const countRow = await queryOne(`SELECT COUNT(*) as total FROM invoices i WHERE ${where}`, args);

    res.json({ success: true, data: invoices, total: Number(countRow?.total || 0) });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// GET /api/v1/invoices/:id — full invoice with line items
router.get('/:id', async (req, res) => {
  try {
    const invoice = await queryOne(`
      SELECT i.*, p.party_name, p.gstin as party_gstin, p.state as party_state,
             p.state_code as party_state_code, p.address as party_address, p.phone as party_phone
      FROM invoices i JOIN parties p ON i.party_id = p.party_id
      WHERE i.invoice_id = ? AND i.is_deleted = 0
    `, [req.params.id]);
    if (!invoice) return res.status(404).json({ success: false, error: 'Invoice not found' });

    const lineItems = await queryAll(
      'SELECT * FROM invoice_items WHERE invoice_id = ? ORDER BY item_line_id',
      [req.params.id]
    );

    const company = await queryOne('SELECT * FROM company WHERE company_id = 1');

    res.json({ success: true, data: { ...invoice, line_items: lineItems, company } });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/v1/invoices — create invoice (Draft) with line items
router.post('/', validateRequest(invoiceSchema), async (req, res) => {
  const d = req.body;
  try {
    const tx = await db.transaction('write');

    try {
      // Get party for supply type detection
      const party = (await tx.execute({ sql: 'SELECT * FROM parties WHERE party_id = ? AND is_deleted = 0', args: [d.party_id] })).rows[0];
      if (!party) { await tx.rollback(); return res.status(404).json({ success: false, error: 'Party not found' }); }

      // Get company for state comparison
      const company = (await tx.execute('SELECT * FROM company WHERE company_id = 1')).rows[0];

      // Determine supply type
      const supplyType = getSupplyType(d.place_of_supply || party.state, company.state);

      // Generate invoice number
      const invoiceNumber = await generateInvoiceNumber(tx);

      // Calculate taxes per line item
      const computedLines = d.line_items.map(item => {
        const tax = calcLineItemTax({
          rateInPaise: item.rate,
          qtyX1000: item.qty,
          discountType: item.discount_type || 'percent',
          discountValue: item.discount_value || 0,
          gstRate: item.gst_rate || 18,
          supplyType
        });
        return { ...item, ...tax };
      });

      // Invoice totals
      let subtotal = 0, totalCgst = 0, totalSgst = 0, totalIgst = 0;
      for (const line of computedLines) {
        subtotal += line.taxableAmount;
        totalCgst += line.cgst;
        totalSgst += line.sgst;
        totalIgst += line.igst;
      }

      const preRound = subtotal + totalCgst + totalSgst + totalIgst;
      const { roundOff, finalTotal } = applyRoundOff(preRound);
      const words = amountInWords(finalTotal);

      // Insert invoice
      const invResult = await tx.execute({
        sql: `INSERT INTO invoices (invoice_number, party_id, invoice_date, invoice_type, supply_type, place_of_supply,
              subtotal, total_cgst, total_sgst, total_igst, round_off, total_amount, amount_in_words, status, remarks)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Draft', ?)`,
        args: [invoiceNumber, d.party_id, d.invoice_date, d.invoice_type, supplyType,
               d.place_of_supply || party.state, subtotal, totalCgst, totalSgst, totalIgst,
               roundOff, finalTotal, words, d.remarks]
      });
      const invoiceId = Number(invResult.lastInsertRowid);

      // Insert line items
      for (const line of computedLines) {
        await tx.execute({
          sql: `INSERT INTO invoice_items (invoice_id, item_id, description, hsn_code, qty, unit, rate,
                discount_type, discount_value, taxable_amount, gst_rate, cgst_amount, sgst_amount, igst_amount, line_total)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          args: [invoiceId, line.item_id || null, line.description, line.hsn_code,
                 line.qty, line.unit || 'PCS', line.rate, line.discount_type || 'percent',
                 line.discount_value || 0, line.taxableAmount, line.gst_rate || 18,
                 line.cgst, line.sgst, line.igst, line.lineTotal]
        });
      }

      // Audit
      await tx.execute({
        sql: `INSERT INTO audit_log (action_type, table_affected, record_id, new_value, remarks)
              VALUES ('INSERT', 'invoices', ?, ?, ?)`,
        args: [invoiceId, JSON.stringify({ invoice_number: invoiceNumber, total: finalTotal }), `Created ${d.invoice_type} invoice: ${invoiceNumber}`]
      });

      await tx.commit();
      res.json({ success: true, data: { invoice_id: invoiceId, invoice_number: invoiceNumber } });
    } catch (err) {
      await tx.rollback();
      throw err;
    }
  } catch (err) {
    console.error('Invoice create error:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/v1/invoices/:id/confirm — Draft → Confirmed + stock update
router.post('/:id/confirm', async (req, res) => {
  try {
    const tx = await db.transaction('write');
    try {
      const inv = (await tx.execute({ sql: 'SELECT * FROM invoices WHERE invoice_id = ? AND is_deleted = 0', args: [req.params.id] })).rows[0];
      if (!inv) { await tx.rollback(); return res.status(404).json({ success: false, error: 'Invoice not found' }); }
      if (inv.status !== 'Draft') { await tx.rollback(); return res.status(400).json({ success: false, error: 'Only Draft invoices can be confirmed' }); }

      // Update status
      await tx.execute({ sql: `UPDATE invoices SET status = 'Confirmed', updated_at = datetime('now') WHERE invoice_id = ?`, args: [req.params.id] });

      // Stock update
      const lineItems = (await tx.execute({ sql: 'SELECT * FROM invoice_items WHERE invoice_id = ?', args: [req.params.id] })).rows;
      const company = (await tx.execute('SELECT negative_stock_mode FROM company WHERE company_id = 1')).rows[0];

      for (const line of lineItems) {
        if (!line.item_id) continue;
        const item = (await tx.execute({ sql: 'SELECT * FROM items WHERE item_id = ?', args: [line.item_id] })).rows[0];
        if (!item || item.is_service) continue;

        let newQty;
        if (inv.invoice_type === 'Sale') {
          newQty = Number(item.stock_qty) - Number(line.qty);
          if (newQty < 0 && company?.negative_stock_mode === 'block') {
            await tx.rollback();
            return res.status(400).json({ success: false, error: `Insufficient stock for ${item.item_name}. Available: ${item.stock_qty}, Required: ${line.qty}` });
          }
        } else {
          newQty = Number(item.stock_qty) + Number(line.qty);
        }
        await tx.execute({ sql: 'UPDATE items SET stock_qty = ?, updated_at = datetime(\'now\') WHERE item_id = ?', args: [newQty, line.item_id] });
      }

      await tx.execute({
        sql: `INSERT INTO audit_log (action_type, table_affected, record_id, remarks) VALUES ('UPDATE', 'invoices', ?, ?)`,
        args: [req.params.id, `Confirmed invoice: ${inv.invoice_number}`]
      });

      await tx.commit();
      res.json({ success: true });
    } catch (err) { await tx.rollback(); throw err; }
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/v1/invoices/:id/cancel — Confirmed → Cancelled + reverse stock
router.post('/:id/cancel', async (req, res) => {
  try {
    const tx = await db.transaction('write');
    try {
      const inv = (await tx.execute({ sql: 'SELECT * FROM invoices WHERE invoice_id = ? AND is_deleted = 0', args: [req.params.id] })).rows[0];
      if (!inv) { await tx.rollback(); return res.status(404).json({ success: false, error: 'Invoice not found' }); }
      if (inv.status !== 'Confirmed') { await tx.rollback(); return res.status(400).json({ success: false, error: 'Only Confirmed invoices can be cancelled' }); }

      await tx.execute({ sql: `UPDATE invoices SET status = 'Cancelled', updated_at = datetime('now') WHERE invoice_id = ?`, args: [req.params.id] });

      // Reverse stock
      const lineItems = (await tx.execute({ sql: 'SELECT * FROM invoice_items WHERE invoice_id = ?', args: [req.params.id] })).rows;
      for (const line of lineItems) {
        if (!line.item_id) continue;
        const item = (await tx.execute({ sql: 'SELECT * FROM items WHERE item_id = ?', args: [line.item_id] })).rows[0];
        if (!item || item.is_service) continue;

        const newQty = inv.invoice_type === 'Sale'
          ? Number(item.stock_qty) + Number(line.qty)  // restore
          : Number(item.stock_qty) - Number(line.qty); // take back

        await tx.execute({ sql: 'UPDATE items SET stock_qty = ?, updated_at = datetime(\'now\') WHERE item_id = ?', args: [newQty, line.item_id] });
      }

      await tx.execute({
        sql: `INSERT INTO audit_log (action_type, table_affected, record_id, remarks) VALUES ('UPDATE', 'invoices', ?, ?)`,
        args: [req.params.id, `Cancelled invoice: ${inv.invoice_number}`]
      });

      await tx.commit();
      res.json({ success: true });
    } catch (err) { await tx.rollback(); throw err; }
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// PUT /api/v1/invoices/:id — update Draft invoice
router.put('/:id', validateRequest(invoiceSchema), async (req, res) => {
  const d = req.body;
  try {
    const inv = await queryOne('SELECT * FROM invoices WHERE invoice_id = ? AND is_deleted = 0', [req.params.id]);
    if (!inv) return res.status(404).json({ success: false, error: 'Invoice not found' });
    if (inv.status !== 'Draft') return res.status(400).json({ success: false, error: 'Cannot edit a non-Draft invoice' });

    const tx = await db.transaction('write');
    try {
      const party = (await tx.execute({ sql: 'SELECT * FROM parties WHERE party_id = ?', args: [d.party_id] })).rows[0];
      const company = (await tx.execute('SELECT * FROM company WHERE company_id = 1')).rows[0];
      const supplyType = getSupplyType(d.place_of_supply || party?.state, company?.state);

      // Recompute
      const computedLines = d.line_items.map(item => {
        const tax = calcLineItemTax({
          rateInPaise: item.rate, qtyX1000: item.qty,
          discountType: item.discount_type || 'percent', discountValue: item.discount_value || 0,
          gstRate: item.gst_rate || 18, supplyType
        });
        return { ...item, ...tax };
      });

      let subtotal = 0, totalCgst = 0, totalSgst = 0, totalIgst = 0;
      for (const l of computedLines) { subtotal += l.taxableAmount; totalCgst += l.cgst; totalSgst += l.sgst; totalIgst += l.igst; }
      const { roundOff, finalTotal } = applyRoundOff(subtotal + totalCgst + totalSgst + totalIgst);

      await tx.execute({
        sql: `UPDATE invoices SET party_id=?, invoice_date=?, invoice_type=?, supply_type=?, place_of_supply=?,
              subtotal=?, total_cgst=?, total_sgst=?, total_igst=?, round_off=?, total_amount=?,
              amount_in_words=?, remarks=?, updated_at=datetime('now') WHERE invoice_id=?`,
        args: [d.party_id, d.invoice_date, d.invoice_type, supplyType, d.place_of_supply || party?.state,
               subtotal, totalCgst, totalSgst, totalIgst, roundOff, finalTotal,
               amountInWords(finalTotal), d.remarks, req.params.id]
      });

      // Delete old line items and re-insert
      await tx.execute({ sql: 'DELETE FROM invoice_items WHERE invoice_id = ?', args: [req.params.id] });
      for (const line of computedLines) {
        await tx.execute({
          sql: `INSERT INTO invoice_items (invoice_id, item_id, description, hsn_code, qty, unit, rate,
                discount_type, discount_value, taxable_amount, gst_rate, cgst_amount, sgst_amount, igst_amount, line_total)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          args: [req.params.id, line.item_id || null, line.description, line.hsn_code,
                 line.qty, line.unit || 'PCS', line.rate, line.discount_type || 'percent',
                 line.discount_value || 0, line.taxableAmount, line.gst_rate || 18,
                 line.cgst, line.sgst, line.igst, line.lineTotal]
        });
      }

      await tx.execute({
        sql: `INSERT INTO audit_log (action_type, table_affected, record_id, old_value, new_value, remarks) VALUES ('UPDATE', 'invoices', ?, ?, ?, ?)`,
        args: [req.params.id, JSON.stringify(inv), JSON.stringify({ total: finalTotal }), `Updated invoice: ${inv.invoice_number}`]
      });

      await tx.commit();
      res.json({ success: true });
    } catch (err) { await tx.rollback(); throw err; }
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// DELETE /api/v1/invoices/:id — soft delete
router.delete('/:id', async (req, res) => {
  try {
    const inv = await queryOne('SELECT * FROM invoices WHERE invoice_id = ? AND is_deleted = 0', [req.params.id]);
    if (!inv) return res.status(404).json({ success: false, error: 'Invoice not found' });

    await runSql(`UPDATE invoices SET is_deleted=1, updated_at=datetime('now') WHERE invoice_id=?`, [req.params.id]);
    await audit('DELETE', 'invoices', req.params.id, inv, null, `Deleted invoice: ${inv.invoice_number}`);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

export default router;
