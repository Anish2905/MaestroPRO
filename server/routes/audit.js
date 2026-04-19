import { Router } from 'express';
import { queryAll } from '../db.js';

const router = Router();

// GET /api/v1/audit — paginated audit trail
router.get('/', async (req, res) => {
  const { table, action, page = 1, limit = 50 } = req.query;
  try {
    let where = '1=1';
    const args = [];
    if (table) { where += ' AND table_affected = ?'; args.push(table); }
    if (action) { where += ' AND action_type = ?'; args.push(action); }

    const offset = (Number(page) - 1) * Number(limit);
    const logs = await queryAll(`
      SELECT * FROM audit_log WHERE ${where}
      ORDER BY changed_at DESC LIMIT ? OFFSET ?
    `, [...args, Number(limit), offset]);

    const countRow = await queryAll(`SELECT COUNT(*) as total FROM audit_log WHERE ${where}`, args);
    res.json({ success: true, data: logs, total: Number(countRow[0]?.total || 0) });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

export default router;
