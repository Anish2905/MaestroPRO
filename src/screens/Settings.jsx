import { useState, useEffect } from 'react'
import { api } from '../api'
import { INDIAN_STATES } from '../lib/format'

export default function Settings({ toast }) {
  const [settings, setSettings] = useState(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)

  // PIN change
  const [showPinChange, setShowPinChange] = useState(false)
  const [currentPin, setCurrentPin] = useState('')
  const [newPin, setNewPin] = useState('')

  useEffect(() => { loadSettings() }, [])

  async function loadSettings() {
    try {
      const res = await api.getSettings()
      setSettings(res.data)
    } catch { toast?.('Failed to load settings', 'error') }
    finally { setLoading(false) }
  }

  async function save() {
    setSaving(true)
    try {
      await api.updateSettings(settings)
      toast?.('Settings saved', 'success')
    } catch (err) { toast?.(err.message, 'error') }
    finally { setSaving(false) }
  }

  async function changePin() {
    if (!currentPin || !newPin) return toast?.('Both PINs required', 'error')
    if (newPin.length < 4) return toast?.('PIN must be at least 4 digits', 'error')
    try {
      await api.changePin(currentPin, newPin)
      toast?.('PIN changed successfully', 'success')
      setShowPinChange(false)
      setCurrentPin('')
      setNewPin('')
    } catch (err) { toast?.(err.message, 'error') }
  }

  if (loading) return <div className="empty-state loading">Loading...</div>
  if (!settings) return <div className="empty-state">Failed to load settings</div>

  const u = (key, val) => setSettings(s => ({ ...s, [key]: val }))

  return (
    <div>
      {/* Company Profile */}
      <div className="section-label">COMPANY PROFILE</div>
      <div className="card mb-16" style={{ padding: 16 }}>
        <div className="form-group">
          <label className="form-label">Company Name</label>
          <input className="form-input" value={settings.name || ''} onChange={e => u('name', e.target.value)} />
        </div>
        <div className="grid-2">
          <div className="form-group">
            <label className="form-label">GSTIN</label>
            <input className="form-input mono" value={settings.gstin || ''} onChange={e => u('gstin', e.target.value.toUpperCase())} maxLength={15} />
          </div>
          <div className="form-group">
            <label className="form-label">Phone</label>
            <input className="form-input" value={settings.phone || ''} onChange={e => u('phone', e.target.value)} />
          </div>
        </div>
        <div className="form-group">
          <label className="form-label">Address</label>
          <textarea className="form-input" value={settings.address || ''} onChange={e => u('address', e.target.value)} rows={2} />
        </div>
        <div className="grid-2">
          <div className="form-group">
            <label className="form-label">Email</label>
            <input className="form-input" value={settings.email || ''} onChange={e => u('email', e.target.value)} />
          </div>
          <div className="form-group">
            <label className="form-label">State</label>
            <select className="form-input" value={settings.state_code || '19'} onChange={e => {
              const st = INDIAN_STATES.find(s => s.code === e.target.value)
              setSettings(s => ({ ...s, state: st?.name || '', state_code: e.target.value }))
            }}>
              {INDIAN_STATES.map(s => <option key={s.code} value={s.code}>{s.name}</option>)}
            </select>
          </div>
        </div>
      </div>

      {/* Bank Details */}
      <div className="section-label">BANK DETAILS</div>
      <div className="card mb-16" style={{ padding: 16 }}>
        <div className="form-group">
          <label className="form-label">Bank Name</label>
          <input className="form-input" value={settings.bank_name || ''} onChange={e => u('bank_name', e.target.value)} />
        </div>
        <div className="grid-2">
          <div className="form-group">
            <label className="form-label">Account Number</label>
            <input className="form-input mono" value={settings.bank_account || ''} onChange={e => u('bank_account', e.target.value)} />
          </div>
          <div className="form-group">
            <label className="form-label">IFSC Code</label>
            <input className="form-input mono" value={settings.bank_ifsc || ''} onChange={e => u('bank_ifsc', e.target.value.toUpperCase())} />
          </div>
        </div>
      </div>

      {/* Invoice Settings */}
      <div className="section-label">INVOICE SETTINGS</div>
      <div className="card mb-16" style={{ padding: 16 }}>
        <div className="grid-2">
          <div className="form-group">
            <label className="form-label">Invoice Prefix</label>
            <input className="form-input mono" value={settings.invoice_prefix || 'INV'} onChange={e => u('invoice_prefix', e.target.value.toUpperCase())} />
          </div>
          <div className="form-group">
            <label className="form-label">FY Start Date</label>
            <input className="form-input mono" type="date" value={settings.fy_start || '2025-04-01'} onChange={e => u('fy_start', e.target.value)} />
          </div>
        </div>
        <div className="form-group">
          <label className="form-label">Terms & Conditions</label>
          <textarea className="form-input" value={settings.terms || ''} onChange={e => u('terms', e.target.value)} rows={3} placeholder="Terms shown on invoices" />
        </div>
        <div className="form-group">
          <label className="form-label">Negative Stock Mode</label>
          <div className="pill-group">
            <button className={`pill ${settings.negative_stock_mode === 'warn' ? 'active' : ''}`} onClick={() => u('negative_stock_mode', 'warn')}>Warn Only</button>
            <button className={`pill ${settings.negative_stock_mode === 'block' ? 'active' : ''}`} onClick={() => u('negative_stock_mode', 'block')}>Block Sale</button>
          </div>
        </div>
      </div>

      {/* Security */}
      <div className="section-label">SECURITY</div>
      <div className="card mb-16" style={{ padding: 16 }}>
        <div className="flex justify-between items-center">
          <div>
            <div style={{ fontSize: 13, fontWeight: 500 }}>App PIN</div>
            <div style={{ fontSize: 11, color: 'var(--muted)' }}>Protect access with a 4-digit PIN</div>
          </div>
          <button className="btn btn-sm" onClick={() => setShowPinChange(true)}>Change PIN</button>
        </div>
      </div>

      {/* App Info */}
      <div className="section-label">APP INFO</div>
      <div className="card mb-16" style={{ padding: 16 }}>
        <div style={{ fontSize: 12, color: 'var(--muted)' }}>
          <div>Version: 1.0.0</div>
          <div>Platform: Web (PWA)</div>
          <div>Database: Turso (libSQL)</div>
          <div>Engine: React 18 + Vite</div>
        </div>
      </div>

      <button className="btn btn-accent btn-full btn-lg" onClick={save} disabled={saving}>
        {saving ? 'Saving...' : 'Save Settings'}
      </button>

      {/* PIN Change Modal */}
      {showPinChange && (
        <>
          <div className="bottom-sheet-overlay" onClick={() => setShowPinChange(false)} />
          <div className="bottom-sheet">
            <div className="bottom-sheet-handle" />
            <div className="bottom-sheet-title">Change PIN</div>
            <div className="bottom-sheet-body">
              <div className="form-group">
                <label className="form-label">Current PIN</label>
                <input className="form-input mono" type="password" value={currentPin} onChange={e => setCurrentPin(e.target.value)} maxLength={8} />
              </div>
              <div className="form-group">
                <label className="form-label">New PIN</label>
                <input className="form-input mono" type="password" value={newPin} onChange={e => setNewPin(e.target.value)} maxLength={8} />
              </div>
            </div>
            <div className="bottom-sheet-footer">
              <button className="btn btn-full" onClick={() => setShowPinChange(false)}>Cancel</button>
              <button className="btn btn-accent btn-full" onClick={changePin}>Change PIN</button>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
