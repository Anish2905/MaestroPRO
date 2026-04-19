import { Router } from 'express';
import { queryOne } from '../db.js';

const router = Router();

// POST /api/v1/auth/verify — verify PIN
router.post('/verify', async (req, res) => {
  const { pin } = req.body;
  if (!pin) return res.status(400).json({ success: false, error: 'PIN is required' });

  try {
    const company = await queryOne('SELECT app_pin FROM company WHERE company_id = 1');
    const storedPin = company?.app_pin || '1234';

    if (pin === storedPin) {
      return res.json({ success: true });
    }
    return res.status(401).json({ success: false, error: 'Invalid PIN' });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// PUT /api/v1/auth/change-pin — change PIN
router.put('/change-pin', async (req, res) => {
  const { current_pin, new_pin } = req.body;
  if (!current_pin || !new_pin) return res.status(400).json({ success: false, error: 'Both PINs required' });
  if (new_pin.length < 4) return res.status(400).json({ success: false, error: 'PIN must be at least 4 digits' });

  try {
    const company = await queryOne('SELECT app_pin FROM company WHERE company_id = 1');
    if (company?.app_pin !== current_pin) {
      return res.status(401).json({ success: false, error: 'Current PIN is incorrect' });
    }
    const { runSql, audit } = await import('../db.js');
    await runSql('UPDATE company SET app_pin = ?, updated_at = datetime(\'now\') WHERE company_id = 1', [new_pin]);
    await audit('UPDATE', 'company', 1, null, { field: 'app_pin' }, 'PIN changed');
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

export default router;
