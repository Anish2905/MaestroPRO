import { useState, useEffect } from 'react'
import { api } from '../api'
import { formatCurrency, formatDate, getTypeBadgeClass, INDIAN_STATES } from '../lib/format'

export default function PartyLedger({ navigate, triggerRefresh, toast }) {
  const [parties, setParties] = useState([])
  const [search, setSearch] = useState('')
  const [selectedParty, setSelectedParty] = useState(null)
  const [partyDetail, setPartyDetail] = useState(null)
  const [showForm, setShowForm] = useState(false)
  const [editParty, setEditParty] = useState(null)
  const [activeTab, setActiveTab] = useState('invoices')
  const [loading, setLoading] = useState(true)

  useEffect(() => { loadParties() }, [])

  async function loadParties() {
    try {
      const res = await api.getParties()
      setParties(res.data || [])
    } catch { toast?.('Failed to load parties', 'error') }
    finally { setLoading(false) }
  }

  async function loadPartyDetail(id) {
    try {
      const res = await api.getParty(id)
      setPartyDetail(res.data)
      setSelectedParty(id)
      setActiveTab('invoices')
    } catch { toast?.('Failed to load party details', 'error') }
  }

  const filtered = parties.filter(p =>
    p.party_name.toLowerCase().includes(search.toLowerCase()) ||
    (p.gstin && p.gstin.includes(search))
  )

  // Party Form
  const [form, setForm] = useState({
    party_name: '', party_type: 'Customer', gstin: '', state: '', state_code: '',
    phone: '', address: '', notes: '', opening_balance: 0, credit_limit: 0
  })

  function openForm(party = null) {
    if (party) {
      setForm({
        party_name: party.party_name, party_type: party.party_type,
        gstin: party.gstin || '', state: party.state || '', state_code: party.state_code || '',
        phone: party.phone || '', address: party.address || '', notes: party.notes || '',
        opening_balance: party.opening_balance || 0, credit_limit: party.credit_limit || 0
      })
      setEditParty(party)
    } else {
      setForm({ party_name: '', party_type: 'Customer', gstin: '', state: '', state_code: '', phone: '', address: '', notes: '', opening_balance: 0, credit_limit: 0 })
      setEditParty(null)
    }
    setShowForm(true)
  }

  async function saveParty() {
    if (!form.party_name) return toast?.('Party name is required', 'error')
    try {
      if (editParty) {
        await api.updateParty(editParty.party_id, form)
        toast?.('Party updated', 'success')
      } else {
        await api.createParty(form)
        toast?.('Party created', 'success')
      }
      setShowForm(false)
      loadParties()
      if (selectedParty) loadPartyDetail(selectedParty)
      triggerRefresh?.()
    } catch (err) { toast?.(err.message, 'error') }
  }

  async function deleteParty(id) {
    if (!confirm('Delete this party and all related records?')) return
    try {
      await api.deleteParty(id)
      toast?.('Party deleted', 'success')
      setSelectedParty(null)
      setPartyDetail(null)
      loadParties()
      triggerRefresh?.()
    } catch (err) { toast?.(err.message, 'error') }
  }

  function handleStateChange(stateCode) {
    const st = INDIAN_STATES.find(s => s.code === stateCode)
    setForm(f => ({ ...f, state: st?.name || '', state_code: stateCode }))
  }

  // ── Party Detail View ──
  if (selectedParty && partyDetail) {
    const p = partyDetail
    return (
      <div>
        <button className="btn btn-ghost mb-12" onClick={() => { setSelectedParty(null); setPartyDetail(null) }}>← Back to list</button>

        <div className="card mb-12">
          <div className="card-body" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <div>
              <div style={{ fontSize: 16, fontWeight: 600 }}>{p.party_name}</div>
              <div className="flex gap-8 mt-8">
                <span className={`badge ${getTypeBadgeClass(p.party_type)}`}>{p.party_type}</span>
                {p.gstin && <span className="badge badge-muted font-mono">{p.gstin}</span>}
              </div>
              {p.phone && <div className="text-muted" style={{ fontSize: 11, marginTop: 6 }}>☎ {p.phone}</div>}
              {p.state && <div className="text-muted" style={{ fontSize: 11 }}>📍 {p.state}</div>}
            </div>
            <div className="flex gap-8">
              <button className="btn btn-sm" onClick={() => openForm(p)}>Edit</button>
              <button className="btn btn-sm btn-red" onClick={() => deleteParty(p.party_id)}>Delete</button>
            </div>
          </div>
        </div>

        {/* Stats */}
        <div className="grid-3 mb-12">
          <div className="card" style={{ textAlign: 'center', padding: 12 }}>
            <div className="metric-label">Total Billed</div>
            <div className="font-mono" style={{ fontSize: 14, fontWeight: 600 }}>{formatCurrency(p.stats.saleTot + p.stats.purchTot)}</div>
          </div>
          <div className="card" style={{ textAlign: 'center', padding: 12 }}>
            <div className="metric-label">Total Paid/Received</div>
            <div className="font-mono" style={{ fontSize: 14, fontWeight: 600 }}>{formatCurrency(p.stats.receiptTot + p.stats.paymentTot)}</div>
          </div>
          <div className="card" style={{ textAlign: 'center', padding: 12 }}>
            <div className="metric-label">Balance</div>
            <div className="font-mono" style={{ fontSize: 14, fontWeight: 600, color: p.balance >= 0 ? 'var(--green)' : 'var(--red)' }}>{formatCurrency(p.balance)}</div>
          </div>
        </div>

        {/* Tabs */}
        <div className="tabs mb-12">
          <button className={`tab ${activeTab === 'invoices' ? 'active' : ''}`} onClick={() => setActiveTab('invoices')}>
            Invoices <span className="tab-badge">{p.invoices?.length || 0}</span>
          </button>
          <button className={`tab ${activeTab === 'transactions' ? 'active' : ''}`} onClick={() => setActiveTab('transactions')}>
            Transactions <span className="tab-badge">{p.transactions?.length || 0}</span>
          </button>
          <button className={`tab ${activeTab === 'overrides' ? 'active' : ''}`} onClick={() => setActiveTab('overrides')}>
            Overrides <span className="tab-badge">{p.overrides?.length || 0}</span>
          </button>
        </div>

        {activeTab === 'invoices' && (
          <div className="card">
            {(p.invoices || []).length === 0 ? (
              <div className="empty-state"><div className="empty-state-desc">No invoices</div></div>
            ) : (
              p.invoices.map(inv => (
                <div className="list-item" key={inv.invoice_id}>
                  <div className="list-item-main">
                    <div className="list-item-title font-mono">{inv.invoice_number}</div>
                    <div className="list-item-sub">{formatDate(inv.invoice_date)} · <span className={`badge ${getTypeBadgeClass(inv.invoice_type)}`}>{inv.invoice_type}</span></div>
                  </div>
                  <div className="list-item-right">
                    <div className="list-item-amount">{formatCurrency(inv.total_amount)}</div>
                    <span className={`badge ${getTypeBadgeClass(inv.status)}`}>{inv.status}</span>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {activeTab === 'transactions' && (
          <div className="card">
            {(p.transactions || []).length === 0 ? (
              <div className="empty-state"><div className="empty-state-desc">No transactions</div></div>
            ) : (
              p.transactions.map(t => (
                <div className="list-item" key={t.txn_id}>
                  <div className="list-item-main">
                    <div className="list-item-title">{t.category}</div>
                    <div className="list-item-sub">{formatDate(t.txn_date)} · <span className={`badge ${getTypeBadgeClass(t.txn_type)}`}>{t.txn_type}</span></div>
                  </div>
                  <div className="list-item-right">
                    <div className={`list-item-amount ${t.txn_type === 'Receipt' ? 'text-green' : 'text-red'}`}>{formatCurrency(t.amount)}</div>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {activeTab === 'overrides' && (
          <div className="card">
            {(p.overrides || []).length === 0 ? (
              <div className="empty-state"><div className="empty-state-desc">No overrides</div></div>
            ) : (
              p.overrides.map(o => (
                <div className="list-item" key={o.override_id}>
                  <div className="list-item-main">
                    <div className="list-item-title">{o.reason}</div>
                    <div className="list-item-sub">{formatDate(o.created_at)}</div>
                  </div>
                  <div className="list-item-right">
                    <div className="list-item-amount text-purple font-mono">{formatCurrency(o.override_amount)}</div>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {/* Party Form Bottom Sheet */}
        {showForm && renderForm()}
      </div>
    )
  }

  // ── Form Render ──
  function renderForm() {
    return (
      <>
        <div className="bottom-sheet-overlay" onClick={() => setShowForm(false)} />
        <div className="bottom-sheet">
          <div className="bottom-sheet-handle" />
          <div className="bottom-sheet-title">{editParty ? 'Edit Party' : 'Add Party'}</div>
          <div className="bottom-sheet-body">
            <div className="form-group">
              <label className="form-label">Party Name *</label>
              <input className="form-input" value={form.party_name} onChange={e => setForm(f => ({ ...f, party_name: e.target.value }))} placeholder="Enter party name" />
            </div>
            <div className="form-group">
              <label className="form-label">Type</label>
              <div className="pill-group">
                {['Customer', 'Vendor', 'Both'].map(t => (
                  <button key={t} className={`pill ${form.party_type === t ? 'active' : ''}`} onClick={() => setForm(f => ({ ...f, party_type: t }))}>{t}</button>
                ))}
              </div>
            </div>
            <div className="grid-2">
              <div className="form-group">
                <label className="form-label">Phone</label>
                <input className="form-input" value={form.phone} onChange={e => setForm(f => ({ ...f, phone: e.target.value }))} placeholder="Phone" />
              </div>
              <div className="form-group">
                <label className="form-label">GSTIN</label>
                <input className="form-input mono" value={form.gstin} onChange={e => setForm(f => ({ ...f, gstin: e.target.value.toUpperCase() }))} placeholder="22AAAAA0000A1Z5" maxLength={15} />
              </div>
            </div>
            <div className="form-group">
              <label className="form-label">State</label>
              <select className="form-input" value={form.state_code} onChange={e => handleStateChange(e.target.value)}>
                <option value="">Select state</option>
                {INDIAN_STATES.map(s => <option key={s.code} value={s.code}>{s.code} — {s.name}</option>)}
              </select>
            </div>
            <div className="form-group">
              <label className="form-label">Address</label>
              <textarea className="form-input" value={form.address} onChange={e => setForm(f => ({ ...f, address: e.target.value }))} placeholder="Address" rows={2} />
            </div>
            <div className="grid-2">
              <div className="form-group">
                <label className="form-label">Opening Balance (₹)</label>
                <input className="form-input mono" type="number" value={form.opening_balance / 100} onChange={e => setForm(f => ({ ...f, opening_balance: Math.round(parseFloat(e.target.value || 0) * 100) }))} />
              </div>
              <div className="form-group">
                <label className="form-label">Credit Limit (₹)</label>
                <input className="form-input mono" type="number" value={form.credit_limit / 100} onChange={e => setForm(f => ({ ...f, credit_limit: Math.round(parseFloat(e.target.value || 0) * 100) }))} />
              </div>
            </div>
            <div className="form-group">
              <label className="form-label">Notes</label>
              <textarea className="form-input" value={form.notes} onChange={e => setForm(f => ({ ...f, notes: e.target.value }))} placeholder="Internal notes" rows={2} />
            </div>
          </div>
          <div className="bottom-sheet-footer">
            <button className="btn btn-full" onClick={() => setShowForm(false)}>Cancel</button>
            <button className="btn btn-accent btn-full" onClick={saveParty}>
              {editParty ? 'Update Party' : 'Add Party'}
            </button>
          </div>
        </div>
      </>
    )
  }

  // ── Party List View (default) ──
  return (
    <div>
      <div className="flex justify-between items-center mb-12">
        <div className="section-label" style={{ margin: 0 }}>PARTIES ({filtered.length})</div>
        <button className="btn btn-accent btn-sm" onClick={() => openForm()}>+ Add Party</button>
      </div>

      <div className="search-bar">
        <span className="search-bar-icon">⌕</span>
        <input
          value={search}
          onChange={e => setSearch(e.target.value)}
          placeholder="Search parties by name or GSTIN..."
        />
      </div>

      <div className="card">
        {loading ? (
          <div className="empty-state loading">Loading...</div>
        ) : filtered.length === 0 ? (
          <div className="empty-state">
            <div className="empty-state-icon">👥</div>
            <div className="empty-state-title">No parties found</div>
            <div className="empty-state-desc">Add your first customer or vendor</div>
          </div>
        ) : (
          filtered.map(p => (
            <div className="list-item" key={p.party_id} onClick={() => loadPartyDetail(p.party_id)}>
              <div className="list-item-main">
                <div className="list-item-title">{p.party_name}</div>
                <div className="list-item-sub">
                  <span className={`badge ${getTypeBadgeClass(p.party_type)}`}>{p.party_type}</span>
                  {p.gstin && <span className="font-mono text-muted" style={{ fontSize: 10, marginLeft: 6 }}>{p.gstin}</span>}
                </div>
              </div>
              <div className="list-item-right">
                <div className={`list-item-amount ${p.balance >= 0 ? 'text-green' : 'text-red'}`}>
                  {formatCurrency(Math.abs(p.balance))}
                </div>
                <div style={{ fontSize: 10, color: 'var(--muted)' }}>
                  {p.balance >= 0 ? 'To Get' : 'To Pay'}
                </div>
              </div>
            </div>
          ))
        )}
      </div>

      {showForm && renderForm()}
    </div>
  )
}
