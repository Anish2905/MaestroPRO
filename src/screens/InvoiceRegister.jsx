import { useState, useEffect } from 'react'
import { api } from '../api'
import { formatCurrency, formatDate, getTypeBadgeClass } from '../lib/format'

export default function InvoiceRegister({ navigate, toast }) {
  const [invoices, setInvoices] = useState([])
  const [loading, setLoading] = useState(true)
  const [total, setTotal] = useState(0)
  const [filter, setFilter] = useState({ type: '', status: '', date_from: '', date_to: '' })
  const [viewInvoice, setViewInvoice] = useState(null)

  useEffect(() => { loadData() }, [filter])

  async function loadData() {
    try {
      const params = {}
      if (filter.type) params.type = filter.type
      if (filter.status) params.status = filter.status
      if (filter.date_from) params.date_from = filter.date_from
      if (filter.date_to) params.date_to = filter.date_to
      const res = await api.getInvoices(params)
      setInvoices(res.data || [])
      setTotal(res.total || 0)
    } catch { toast?.('Failed', 'error') }
    finally { setLoading(false) }
  }

  async function viewFull(id) {
    try {
      const res = await api.getInvoice(id)
      setViewInvoice(res.data)
    } catch { toast?.('Failed to load', 'error') }
  }

  async function confirmInv(id) {
    try { await api.confirmInvoice(id); toast?.('Confirmed', 'success'); loadData(); setViewInvoice(null) }
    catch (err) { toast?.(err.message, 'error') }
  }

  async function cancelInv(id) {
    if (!confirm('Cancel this invoice?')) return
    try { await api.cancelInvoice(id); toast?.('Cancelled', 'success'); loadData(); setViewInvoice(null) }
    catch (err) { toast?.(err.message, 'error') }
  }

  // Detail view
  if (viewInvoice) {
    const inv = viewInvoice
    return (
      <div>
        <button className="btn btn-ghost mb-12 no-print" onClick={() => setViewInvoice(null)}>← Back</button>

        <div className="invoice-print">
          <div className="card mb-12">
            <div className="card-header">
            <span className="card-title font-mono">{inv.invoice_number}</span>
            <span className={`badge ${getTypeBadgeClass(inv.status)}`}>{inv.status}</span>
          </div>
          <div className="card-body">
            <div className="grid-2" style={{ fontSize: 12 }}>
              <div><span className="text-muted">Party:</span> {inv.party_name}</div>
              <div><span className="text-muted">Type:</span> <span className={`badge ${getTypeBadgeClass(inv.invoice_type)}`}>{inv.invoice_type}</span></div>
              <div><span className="text-muted">Date:</span> <span className="font-mono">{formatDate(inv.invoice_date)}</span></div>
              <div><span className="text-muted">Supply:</span> {inv.supply_type}</div>
              {inv.party_gstin && <div><span className="text-muted">GSTIN:</span> <span className="font-mono">{inv.party_gstin}</span></div>}
            </div>
          </div>
        </div>

        {/* Line Items */}
        <div className="card mb-12">
          <div className="card-header"><span className="card-title">Line Items</span></div>
          <div className="data-table-wrap">
            <table className="data-table">
              <thead><tr><th>#</th><th>Description</th><th>HSN</th><th className="right">Qty</th><th className="right">Rate</th><th className="right">Tax</th><th className="right">Total</th></tr></thead>
              <tbody>
                {(inv.line_items || []).map((l, i) => (
                  <tr key={l.item_line_id}>
                    <td className="mono">{i + 1}</td>
                    <td>{l.description}</td>
                    <td className="mono">{l.hsn_code}</td>
                    <td className="right mono">{l.qty / 1000} {l.unit}</td>
                    <td className="right mono">{formatCurrency(l.rate)}</td>
                    <td className="right mono">{formatCurrency(l.cgst_amount + l.sgst_amount + l.igst_amount)}</td>
                    <td className="right mono">{formatCurrency(l.line_total)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Totals */}
        <div className="invoice-summary mb-12">
          <div className="summary-row"><span className="label">Subtotal</span><span className="value">{formatCurrency(inv.subtotal)}</span></div>
          {inv.supply_type === 'Intra' ? (
            <><div className="summary-row"><span className="label">CGST</span><span className="value">{formatCurrency(inv.total_cgst)}</span></div>
              <div className="summary-row"><span className="label">SGST</span><span className="value">{formatCurrency(inv.total_sgst)}</span></div></>
          ) : (
            <div className="summary-row"><span className="label">IGST</span><span className="value">{formatCurrency(inv.total_igst)}</span></div>
          )}
          {inv.round_off !== 0 && <div className="summary-row"><span className="label">Round Off</span><span className="value">{formatCurrency(inv.round_off)}</span></div>}
          <div className="summary-row highlight"><span className="label">TOTAL</span><span className="value">{formatCurrency(inv.total_amount)}</span></div>
        </div>

        {inv.amount_in_words && (
          <div className="card mb-12"><div className="card-body" style={{ fontSize: 11, fontStyle: 'italic', color: 'var(--muted)' }}>{inv.amount_in_words}</div></div>
        )}

        </div>

        <div className="no-print" style={{ display: 'flex', gap: 8 }}>
          {inv.status === 'Draft' && <button className="btn btn-green" onClick={() => confirmInv(inv.invoice_id)}>✓ Confirm</button>}
          {inv.status === 'Confirmed' && <button className="btn btn-red" onClick={() => cancelInv(inv.invoice_id)}>✗ Cancel</button>}
          <button className="btn" onClick={() => window.print()}>🖨 Print</button>
        </div>
      </div>
    )
  }

  // List view
  return (
    <div>
      <div className="filter-bar">
        <select className="form-input" value={filter.type} onChange={e => setFilter(f => ({ ...f, type: e.target.value }))}>
          <option value="">All Types</option><option value="Sale">Sale</option><option value="Purchase">Purchase</option>
        </select>
        <select className="form-input" value={filter.status} onChange={e => setFilter(f => ({ ...f, status: e.target.value }))}>
          <option value="">All Status</option><option value="Draft">Draft</option><option value="Confirmed">Confirmed</option><option value="Cancelled">Cancelled</option>
        </select>
        <input className="form-input" type="date" value={filter.date_from} onChange={e => setFilter(f => ({ ...f, date_from: e.target.value }))} />
        <input className="form-input" type="date" value={filter.date_to} onChange={e => setFilter(f => ({ ...f, date_to: e.target.value }))} />
      </div>

      <div className="section-label">{total} INVOICES</div>

      <div className="card">
        {loading ? <div className="empty-state loading">Loading...</div> : invoices.length === 0 ? (
          <div className="empty-state">
            <div className="empty-state-icon">◬</div>
            <div className="empty-state-title">No invoices</div>
            <div className="empty-state-desc">Create your first invoice</div>
          </div>
        ) : (
          invoices.map(inv => (
            <div className="list-item" key={inv.invoice_id} onClick={() => viewFull(inv.invoice_id)}>
              <div className="list-item-main">
                <div className="list-item-title font-mono">{inv.invoice_number}</div>
                <div className="list-item-sub">
                  {inv.party_name} · {formatDate(inv.invoice_date)}
                  {' · '}
                  <span className={`badge ${getTypeBadgeClass(inv.invoice_type)}`}>{inv.invoice_type}</span>
                </div>
              </div>
              <div className="list-item-right">
                <div className="list-item-amount">{formatCurrency(inv.total_amount)}</div>
                <span className={`badge ${getTypeBadgeClass(inv.status)}`}>{inv.status}</span>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  )
}
