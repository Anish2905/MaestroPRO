import { Router } from 'express';
import { queryAll, queryOne, runSql, audit } from '../db.js';
import { itemSchema, validateRequest } from '../validators.js';

const router = Router();

// GET /api/v1/items — list all items
router.get('/', async (req, res) => {
  try {
    const { search, low_stock } = req.query;
    let where = 'is_deleted = 0';
    const args = [];

    if (search) { where += ' AND (item_name LIKE ? OR hsn_code LIKE ?)'; args.push(`%${search}%`, `%${search}%`); }
    if (low_stock === '1') { where += ' AND stock_qty <= low_stock_threshold AND is_service = 0'; }

    const items = await queryAll(`SELECT * FROM items WHERE ${where} ORDER BY item_name ASC`, args);
    res.json({ success: true, data: items });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// GET /api/v1/items/:id
router.get('/:id', async (req, res) => {
  try {
    const item = await queryOne('SELECT * FROM items WHERE item_id = ? AND is_deleted = 0', [req.params.id]);
    if (!item) return res.status(404).json({ success: false, error: 'Item not found' });
    res.json({ success: true, data: item });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/v1/items — create item
router.post('/', validateRequest(itemSchema), async (req, res) => {
  const d = req.body;
  try {
    const r = await runSql(
      `INSERT INTO items (item_name, hsn_code, unit, purchase_rate, sale_rate, gst_rate, stock_qty, low_stock_threshold, is_service)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [d.item_name, d.hsn_code, d.unit, d.purchase_rate, d.sale_rate, d.gst_rate, d.stock_qty, d.low_stock_threshold, d.is_service]
    );
    await audit('INSERT', 'items', r.lastInsertRowid, null, d, `Created item: ${d.item_name}`);
    res.json({ success: true, data: { item_id: r.lastInsertRowid } });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// PUT /api/v1/items/:id
router.put('/:id', validateRequest(itemSchema), async (req, res) => {
  const d = req.body;
  try {
    const old = await queryOne('SELECT * FROM items WHERE item_id = ? AND is_deleted = 0', [req.params.id]);
    if (!old) return res.status(404).json({ success: false, error: 'Item not found' });

    await runSql(
      `UPDATE items SET item_name=?, hsn_code=?, unit=?, purchase_rate=?, sale_rate=?, gst_rate=?,
       stock_qty=?, low_stock_threshold=?, is_service=?, updated_at=datetime('now') WHERE item_id=?`,
      [d.item_name, d.hsn_code, d.unit, d.purchase_rate, d.sale_rate, d.gst_rate, d.stock_qty, d.low_stock_threshold, d.is_service, req.params.id]
    );
    await audit('UPDATE', 'items', req.params.id, old, d, `Updated item: ${d.item_name}`);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// DELETE /api/v1/items/:id
router.delete('/:id', async (req, res) => {
  try {
    const old = await queryOne('SELECT * FROM items WHERE item_id = ? AND is_deleted = 0', [req.params.id]);
    if (!old) return res.status(404).json({ success: false, error: 'Item not found' });

    await runSql(`UPDATE items SET is_deleted=1, updated_at=datetime('now') WHERE item_id=?`, [req.params.id]);
    await audit('DELETE', 'items', req.params.id, old, null, `Deleted item: ${old.item_name}`);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

export default router;
