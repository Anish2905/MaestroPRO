import { useState, useEffect } from 'react'
import { api } from '../api'
import { formatCurrency, parseToPaise } from '../lib/format'

export default function BalanceTracker({ navigate, triggerRefresh, toast }) {
  const [data, setData] = useState({ toPay: [], toGet: [] })
  const [activeTab, setActiveTab] = useState('toGet')
  const [loading, setLoading] = useState(true)
  const [showOverride, setShowOverride] = useState(false)
  const [parties, setParties] = useState([])
  const [overrideForm, setOverrideForm] = useState({ party_id: '', override_amount: 0, reason: '' })

  useEffect(() => {
    loadData()
    api.getParties().then(r => setParties(r.data || [])).catch(() => {})
  }, [])

  async function loadData() {
    try {
      const res = await api.getBalanceTracker()
      setData(res.data || { toPay: [], toGet: [] })
    } catch { toast?.('Failed to load balance data', 'error') }
    finally { setLoading(false) }
  }

  async function saveOverride() {
    if (!overrideForm.party_id) return toast?.('Select a party', 'error')
    if (!overrideForm.reason) return toast?.('Reason is required', 'error')
    try {
      await api.createBalanceOverride({
        party_id: Number(overrideForm.party_id),
        override_amount: overrideForm.override_amount,
        reason: overrideForm.reason
      })
      toast?.('Balance override saved', 'success')
      setShowOverride(false)
      setOverrideForm({ party_id: '', override_amount: 0, reason: '' })
      loadData()
      triggerRefresh?.()
    } catch (err) { toast?.(err.message, 'error') }
  }

  const list = activeTab === 'toGet' ? data.toGet : data.toPay

  function getProgressColor(pct) {
    if (pct > 66) return 'green'
    if (pct > 33) return 'amber'
    return 'red'
  }

  return (
    <div>
      {/* Tabs */}
      <div className="tabs mb-12">
        <button className={`tab ${activeTab === 'toGet' ? 'active' : ''}`} onClick={() => setActiveTab('toGet')}>
          To Get <span className="tab-badge">{data.toGet.length}</span>
        </button>
        <button className={`tab ${activeTab === 'toPay' ? 'active' : ''}`} onClick={() => setActiveTab('toPay')}>
          To Pay <span className="tab-badge">{data.toPay.length}</span>
        </button>
        <div style={{ flex: 1 }} />
        <button className="btn btn-sm" onClick={() => setShowOverride(true)}>Manual Override</button>
      </div>

      {/* Party List */}
      <div className="card">
        {loading ? <div className="empty-state loading">Loading...</div> : list.length === 0 ? (
          <div className="empty-state">
            <div className="empty-state-icon">{activeTab === 'toGet' ? '↓' : '↑'}</div>
            <div className="empty-state-title">No {activeTab === 'toGet' ? 'receivables' : 'payables'}</div>
          </div>
        ) : (
          list.map(p => {
            const paidPct = p.total_billed > 0 ? Math.min(100, Math.round((p.total_paid / p.total_billed) * 100)) : 0
            return (
              <div className="list-item" key={p.party_id} style={{ flexDirection: 'column', alignItems: 'stretch' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div>
                    <div className="list-item-title">{p.party_name}</div>
                    <div className="list-item-sub">{p.party_type}</div>
                  </div>
                  <div className="list-item-right">
                    <div className={`list-item-amount ${activeTab === 'toGet' ? 'text-green' : 'text-red'}`}>
                      {formatCurrency(p.balance)}
                    </div>
                  </div>
                </div>
                <div className="progress-bar">
                  <div className={`progress-fill ${getProgressColor(paidPct)}`} style={{ width: `${paidPct}%` }} />
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10, color: 'var(--muted)' }}>
                  <span>{paidPct}% settled</span>
                  <button className="btn btn-sm btn-green" style={{ padding: '2px 8px', fontSize: 10, minHeight: 'auto' }}
                    onClick={(e) => { e.stopPropagation(); navigate('expenses') }}>
                    + {activeTab === 'toGet' ? 'Receipt' : 'Pay'}
                  </button>
                </div>
              </div>
            )
          })
        )}
      </div>

      {/* Override Bottom Sheet */}
      {showOverride && (
        <>
          <div className="bottom-sheet-overlay" onClick={() => setShowOverride(false)} />
          <div className="bottom-sheet">
            <div className="bottom-sheet-handle" />
            <div className="bottom-sheet-title">Manual Balance Override</div>
            <div className="bottom-sheet-body">
              <div className="form-group">
                <label className="form-label">Party *</label>
                <select className="form-input" value={overrideForm.party_id}
                  onChange={e => setOverrideForm(f => ({ ...f, party_id: e.target.value }))}>
                  <option value="">Select party</option>
                  {parties.map(p => <option key={p.party_id} value={p.party_id}>{p.party_name}</option>)}
                </select>
              </div>
              <div className="form-group">
                <label className="form-label">Amount (₹)</label>
                <input className="form-input mono" type="number" step="0.01"
                  value={overrideForm.override_amount / 100}
                  onChange={e => setOverrideForm(f => ({ ...f, override_amount: parseToPaise(e.target.value) }))} />
              </div>
              <div className="form-group">
                <label className="form-label">Reason *</label>
                <textarea className="form-input" value={overrideForm.reason}
                  onChange={e => setOverrideForm(f => ({ ...f, reason: e.target.value }))}
                  placeholder="Mandatory reason for override" rows={3} />
              </div>
            </div>
            <div className="bottom-sheet-footer">
              <button className="btn btn-full" onClick={() => setShowOverride(false)}>Cancel</button>
              <button className="btn btn-accent btn-full" onClick={saveOverride}>Save Override</button>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
