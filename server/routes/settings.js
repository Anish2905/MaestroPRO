import { Router } from 'express';
import { queryOne, runSql, audit } from '../db.js';
import { companySchema, validateRequest } from '../validators.js';

const router = Router();

// GET /api/v1/settings — company config
router.get('/', async (req, res) => {
  try {
    const company = await queryOne('SELECT * FROM company WHERE company_id = 1');
    if (!company) {
      await runSql(`INSERT OR IGNORE INTO company (company_id, name, state, state_code) VALUES (1, 'Maestro Engineering Works', 'West Bengal', '19')`);
      const c = await queryOne('SELECT * FROM company WHERE company_id = 1');
      return res.json({ success: true, data: c });
    }
    res.json({ success: true, data: company });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// PUT /api/v1/settings — update company config
router.put('/', validateRequest(companySchema), async (req, res) => {
  const d = req.body;
  try {
    const old = await queryOne('SELECT * FROM company WHERE company_id = 1');

    const fields = [];
    const values = [];
    for (const [key, val] of Object.entries(d)) {
      if (val !== undefined && key !== 'company_id') {
        fields.push(`${key} = ?`);
        values.push(val);
      }
    }
    if (fields.length === 0) return res.json({ success: true });

    fields.push(`updated_at = datetime('now')`);
    values.push(1); // company_id

    await runSql(`UPDATE company SET ${fields.join(', ')} WHERE company_id = ?`, values);
    await audit('UPDATE', 'company', 1, old, d, 'Updated company settings');
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

export default router;
