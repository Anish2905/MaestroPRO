import { useState, useEffect } from 'react'
import { api } from '../api'
import { formatCurrency, formatDate, getTypeBadgeClass, today, parseToPaise } from '../lib/format'

export default function Expenses({ navigate, triggerRefresh, toast }) {
  const [data, setData] = useState([])
  const [summary, setSummary] = useState({ totalOutgoing: 0, totalIncoming: 0 })
  const [loading, setLoading] = useState(true)
  const [showForm, setShowForm] = useState(false)
  const [parties, setParties] = useState([])
  const [filter, setFilter] = useState({ txn_type: '', date_from: '', date_to: '' })

  const [form, setForm] = useState({
    txn_date: today(), txn_type: 'Payment Made', category: 'General',
    party_id: '', amount: 0, remarks: ''
  })

  useEffect(() => {
    loadData()
    api.getParties().then(r => setParties(r.data || [])).catch(() => {})
  }, [])

  async function loadData() {
    try {
      const params = {}
      if (filter.txn_type) params.txn_type = filter.txn_type
      if (filter.date_from) params.date_from = filter.date_from
      if (filter.date_to) params.date_to = filter.date_to
      const res = await api.getTransactions(params)
      setData(res.data || [])
      setSummary(res.summary || { totalOutgoing: 0, totalIncoming: 0 })
    } catch { toast?.('Failed to load transactions', 'error') }
    finally { setLoading(false) }
  }

  useEffect(() => { loadData() }, [filter])

  async function save() {
    if (!form.amount) return toast?.('Amount is required', 'error')
    try {
      await api.createTransaction({
        ...form,
        party_id: form.party_id ? Number(form.party_id) : null,
        amount: form.amount
      })
      toast?.('Transaction saved', 'success')
      setShowForm(false)
      setForm({ txn_date: today(), txn_type: 'Payment Made', category: 'General', party_id: '', amount: 0, remarks: '' })
      loadData()
      triggerRefresh?.()
    } catch (err) { toast?.(err.message, 'error') }
  }

  async function deleteTxn(id) {
    if (!confirm('Delete this transaction?')) return
    try {
      await api.deleteTransaction(id)
      toast?.('Deleted', 'success')
      loadData()
      triggerRefresh?.()
    } catch (err) { toast?.(err.message, 'error') }
  }

  const net = summary.totalIncoming - summary.totalOutgoing

  return (
    <div>
      {/* Summary Strip */}
      <div className="grid-3 mb-16">
        <div className="metric-card red">
          <div className="metric-label">Total Outgoing</div>
          <div className="metric-amount red font-mono">{formatCurrency(summary.totalOutgoing)}</div>
        </div>
        <div className="metric-card green">
          <div className="metric-label">Total Incoming</div>
          <div className="metric-amount green font-mono">{formatCurrency(summary.totalIncoming)}</div>
        </div>
        <div className="metric-card amber">
          <div className="metric-label">Net Cash Flow</div>
          <div className={`metric-amount ${net >= 0 ? 'green' : 'red'} font-mono`}>{formatCurrency(net)}</div>
        </div>
      </div>

      {/* Filters */}
      <div className="filter-bar">
        <select className="form-input" value={filter.txn_type} onChange={e => setFilter(f => ({ ...f, txn_type: e.target.value }))}>
          <option value="">All Types</option>
          <option value="Payment Made">Payment Made</option>
          <option value="Receipt">Receipt</option>
          <option value="Expense">Expense</option>
          <option value="Salary">Salary</option>
        </select>
        <input className="form-input" type="date" value={filter.date_from} onChange={e => setFilter(f => ({ ...f, date_from: e.target.value }))} placeholder="From" />
        <input className="form-input" type="date" value={filter.date_to} onChange={e => setFilter(f => ({ ...f, date_to: e.target.value }))} placeholder="To" />
      </div>

      {/* Transaction List */}
      <div className="card">
        {loading ? <div className="empty-state loading">Loading...</div> : data.length === 0 ? (
          <div className="empty-state">
            <div className="empty-state-icon">↕</div>
            <div className="empty-state-title">No transactions yet</div>
            <div className="empty-state-desc">Record a payment or receipt to get started</div>
          </div>
        ) : (
          data.map(t => (
            <div className="list-item" key={t.txn_id} onClick={() => deleteTxn(t.txn_id)}>
              <div className="list-item-main">
                <div className="list-item-title">{t.party_name || t.category}</div>
                <div className="list-item-sub">
                  <span className="font-mono text-muted" style={{ fontSize: 10 }}>#{t.txn_id}</span>
                  {' · '}
                  <span className={`badge ${getTypeBadgeClass(t.txn_type)}`}>{t.txn_type}</span>
                  {' · '}
                  {formatDate(t.txn_date)}
                </div>
              </div>
              <div className="list-item-right">
                <div className={`list-item-amount ${t.txn_type === 'Receipt' ? 'text-green' : 'text-red'}`}>
                  {t.txn_type === 'Receipt' ? '+' : '-'}{formatCurrency(t.amount)}
                </div>
              </div>
            </div>
          ))
        )}
      </div>

      {/* FAB */}
      <button className="fab" onClick={() => setShowForm(true)}>+</button>

      {/* Form Bottom Sheet */}
      {showForm && (
        <>
          <div className="bottom-sheet-overlay" onClick={() => setShowForm(false)} />
          <div className="bottom-sheet">
            <div className="bottom-sheet-handle" />
            <div className="bottom-sheet-title">New Transaction</div>
            <div className="bottom-sheet-body">
              <div className="form-group">
                <label className="form-label">Type</label>
                <div className="pill-group">
                  {['Payment Made', 'Receipt', 'Expense', 'Salary'].map(t => (
                    <button key={t} className={`pill ${form.txn_type === t ? 'active' : ''}`}
                      onClick={() => setForm(f => ({ ...f, txn_type: t }))}>{t}</button>
                  ))}
                </div>
              </div>
              <div className="grid-2">
                <div className="form-group">
                  <label className="form-label">Date</label>
                  <input className="form-input" type="date" value={form.txn_date} onChange={e => setForm(f => ({ ...f, txn_date: e.target.value }))} />
                </div>
                <div className="form-group">
                  <label className="form-label">Amount (₹)*</label>
                  <input className="form-input mono" type="number" step="0.01" value={form.amount / 100}
                    onChange={e => setForm(f => ({ ...f, amount: parseToPaise(e.target.value) }))} />
                </div>
              </div>
              <div className="form-group">
                <label className="form-label">Party</label>
                <select className="form-input" value={form.party_id} onChange={e => setForm(f => ({ ...f, party_id: e.target.value }))}>
                  <option value="">— No Party —</option>
                  {parties.map(p => <option key={p.party_id} value={p.party_id}>{p.party_name}</option>)}
                </select>
              </div>
              <div className="form-group">
                <label className="form-label">Category</label>
                <input className="form-input" value={form.category} onChange={e => setForm(f => ({ ...f, category: e.target.value }))} placeholder="e.g. Material, Labour, Rent" />
              </div>
              <div className="form-group">
                <label className="form-label">Remarks</label>
                <textarea className="form-input" value={form.remarks} onChange={e => setForm(f => ({ ...f, remarks: e.target.value }))} rows={2} />
              </div>
            </div>
            <div className="bottom-sheet-footer">
              <button className="btn btn-full" onClick={() => setShowForm(false)}>Cancel</button>
              <button className="btn btn-accent btn-full" onClick={save}>Save Transaction</button>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
