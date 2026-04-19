import { useState, useEffect } from 'react'
import { api } from '../api'
import { formatCurrency, formatDate } from '../lib/format'

export default function Reports({ toast }) {
  const [activeReport, setActiveReport] = useState(null)
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(false)
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')

  async function loadReport(type) {
    setActiveReport(type)
    setLoading(true)
    try {
      const params = {}
      if (dateFrom) params.date_from = dateFrom
      if (dateTo) params.date_to = dateTo

      let res
      switch (type) {
        case 'gstr1': res = await api.getGSTR1(params); break
        case 'outstanding': res = await api.getOutstanding(); break
        case 'pnl': res = await api.getPnL(params); break
        default: return
      }
      setData(res.data)
    } catch { toast?.('Failed to load report', 'error') }
    finally { setLoading(false) }
  }

  const reports = [
    { key: 'gstr1', label: 'GSTR-1 Summary', icon: '◎', desc: 'B2B, B2C, and HSN Summary' },
    { key: 'outstanding', label: 'Outstanding Report', icon: '⊡', desc: 'Ageing analysis (0-30, 31-60, 61-90, 90+)' },
    { key: 'pnl', label: 'Profit & Loss', icon: '◈', desc: 'Revenue, COGS, expenses, net profit' },
  ]

  if (!activeReport) {
    return (
      <div>
        <div className="section-label">REPORTS</div>

        <div className="filter-bar mb-16">
          <input className="form-input" type="date" value={dateFrom} onChange={e => setDateFrom(e.target.value)} placeholder="From" />
          <input className="form-input" type="date" value={dateTo} onChange={e => setDateTo(e.target.value)} placeholder="To" />
        </div>

        <div className="grid-2">
          {reports.map(r => (
            <div key={r.key} className="card" style={{ cursor: 'pointer', padding: 16 }} onClick={() => loadReport(r.key)}>
              <div style={{ fontSize: 20, marginBottom: 8 }}>{r.icon}</div>
              <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 4 }}>{r.label}</div>
              <div style={{ fontSize: 11, color: 'var(--muted)' }}>{r.desc}</div>
            </div>
          ))}
        </div>
      </div>
    )
  }

  return (
    <div>
      <button className="btn btn-ghost mb-12" onClick={() => { setActiveReport(null); setData(null) }}>← Back to Reports</button>

      {loading ? <div className="empty-state loading">Loading...</div> : (
        <>
          {/* GSTR-1 */}
          {activeReport === 'gstr1' && data && (
            <div>
              <div className="section-label">B2B INVOICES (Registered Parties)</div>
              <div className="card mb-12">
                {data.b2b?.length === 0 ? <div className="empty-state"><div className="empty-state-desc">No B2B invoices</div></div> : (
                  <div className="data-table-wrap">
                    <table className="data-table">
                      <thead><tr><th>Invoice</th><th>Date</th><th>Party</th><th>GSTIN</th><th className="right">Taxable</th><th className="right">Tax</th><th className="right">Total</th></tr></thead>
                      <tbody>
                        {(data.b2b || []).map(i => (
                          <tr key={i.invoice_id}>
                            <td className="mono">{i.invoice_number}</td>
                            <td className="mono">{formatDate(i.invoice_date)}</td>
                            <td>{i.party_name}</td>
                            <td className="mono">{i.gstin}</td>
                            <td className="right mono">{formatCurrency(i.subtotal)}</td>
                            <td className="right mono">{formatCurrency(Number(i.total_cgst) + Number(i.total_sgst) + Number(i.total_igst))}</td>
                            <td className="right mono">{formatCurrency(i.total_amount)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              <div className="section-label">B2C INVOICES (Unregistered Parties)</div>
              <div className="card mb-12">
                {data.b2c?.length === 0 ? <div className="empty-state"><div className="empty-state-desc">No B2C invoices</div></div> : (
                  <div className="data-table-wrap">
                    <table className="data-table">
                      <thead><tr><th>Invoice</th><th>Date</th><th>Party</th><th className="right">Total</th></tr></thead>
                      <tbody>
                        {(data.b2c || []).map(i => (
                          <tr key={i.invoice_id}>
                            <td className="mono">{i.invoice_number}</td>
                            <td className="mono">{formatDate(i.invoice_date)}</td>
                            <td>{i.party_name}</td>
                            <td className="right mono">{formatCurrency(i.total_amount)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              <div className="section-label">HSN SUMMARY</div>
              <div className="card">
                {data.hsnSummary?.length === 0 ? <div className="empty-state"><div className="empty-state-desc">No HSN data</div></div> : (
                  <div className="data-table-wrap">
                    <table className="data-table">
                      <thead><tr><th>HSN</th><th>GST%</th><th className="right">Taxable</th><th className="right">CGST</th><th className="right">SGST</th><th className="right">IGST</th></tr></thead>
                      <tbody>
                        {(data.hsnSummary || []).map((h, i) => (
                          <tr key={i}>
                            <td className="mono">{h.hsn_code}</td>
                            <td className="mono">{h.gst_rate}%</td>
                            <td className="right mono">{formatCurrency(h.taxable_value)}</td>
                            <td className="right mono">{formatCurrency(h.cgst)}</td>
                            <td className="right mono">{formatCurrency(h.sgst)}</td>
                            <td className="right mono">{formatCurrency(h.igst)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Outstanding */}
          {activeReport === 'outstanding' && data && (
            <div>
              <div className="section-label">OUTSTANDING AGEING</div>
              <div className="card">
                {data.length === 0 ? <div className="empty-state"><div className="empty-state-desc">No outstanding balances</div></div> : (
                  <div className="data-table-wrap">
                    <table className="data-table">
                      <thead><tr><th>Party</th><th>Type</th><th>Bucket</th><th>Days</th><th className="right">Balance</th></tr></thead>
                      <tbody>
                        {data.map(p => (
                          <tr key={p.party_id}>
                            <td>{p.party_name}</td>
                            <td><span className={`badge ${p.party_type === 'Customer' ? 'badge-green' : 'badge-red'}`}>{p.party_type}</span></td>
                            <td><span className={`badge ${p.bucket === '90+' ? 'badge-red' : p.bucket === '61-90' ? 'badge-amber' : 'badge-muted'}`}>{p.bucket}</span></td>
                            <td className="mono">{p.ageingDays}d</td>
                            <td className={`right mono ${p.balance > 0 ? 'text-green' : 'text-red'}`}>{formatCurrency(Math.abs(p.balance))}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* P&L */}
          {activeReport === 'pnl' && data && (
            <div>
              <div className="section-label">PROFIT & LOSS</div>
              <div className="invoice-summary">
                <div className="summary-row"><span className="label">Revenue (Sales)</span><span className="value text-green">{formatCurrency(data.revenue)}</span></div>
                <div className="summary-row"><span className="label">Cost of Goods (Purchases)</span><span className="value text-red">{formatCurrency(data.cogs)}</span></div>
                <div className="summary-row" style={{ borderTop: '1px solid var(--border)' }}><span className="label" style={{ fontWeight: 600 }}>Gross Profit</span><span className="value" style={{ fontWeight: 600 }}>{formatCurrency(data.grossProfit)}</span></div>
                <div className="summary-row"><span className="label">Expenses & Salary</span><span className="value text-red">{formatCurrency(data.expenses)}</span></div>
                <div className="summary-row highlight"><span className="label">Net Profit</span><span className={`value ${data.netProfit >= 0 ? 'text-green' : 'text-red'}`}>{formatCurrency(data.netProfit)}</span></div>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  )
}
