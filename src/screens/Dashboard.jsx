import { useState, useEffect } from 'react'
import { api } from '../api'
import { formatCurrency, formatDate, getRelativeTime, getTypeBadgeClass } from '../lib/format'

export default function Dashboard({ navigate, toast }) {
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    loadData()
  }, [])

  async function loadData() {
    try {
      const res = await api.getDashboard()
      setData(res.data)
    } catch (err) {
      toast?.('Failed to load dashboard', 'error')
    } finally {
      setLoading(false)
    }
  }

  if (loading) return <div className="empty-state loading"><div className="empty-state-icon">◈</div>Loading...</div>

  const m = data?.metrics || { toGet: 0, toPay: 0, netBalance: 0, thisMonthSales: 0 }

  return (
    <div>
      {/* Metric Cards */}
      <div className="metric-grid">
        <div className="metric-card green">
          <div className="metric-label">Total To Get</div>
          <div className="metric-amount green font-mono">{formatCurrency(m.toGet)}</div>
        </div>
        <div className="metric-card red">
          <div className="metric-label">Total To Pay</div>
          <div className="metric-amount red font-mono">{formatCurrency(m.toPay)}</div>
        </div>
        <div className="metric-card amber">
          <div className="metric-label">Net Balance</div>
          <div className="metric-amount amber font-mono">{formatCurrency(m.netBalance)}</div>
        </div>
        <div className="metric-card blue">
          <div className="metric-label">This Month Sales</div>
          <div className="metric-amount blue font-mono">{formatCurrency(m.thisMonthSales)}</div>
        </div>
      </div>

      {/* Recent Activity + Top Outstanding */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: 12 }}>
        {/* Recent Activity */}
        <div className="card">
          <div className="card-header">
            <span className="card-title">Recent Activity</span>
            <span className="card-link" onClick={() => navigate('audit')}>View all →</span>
          </div>
          <div className="card-body">
            {(data?.recentActivity || []).length === 0 ? (
              <div className="empty-state">
                <div className="empty-state-icon">📋</div>
                <div className="empty-state-desc">No activity yet. Create an invoice to begin.</div>
              </div>
            ) : (
              data.recentActivity.slice(0, 5).map(a => (
                <div className="activity-item" key={a.log_id}>
                  <div className="activity-dot" style={{
                    backgroundColor: a.icon === 'green' ? 'var(--green)' : a.icon === 'red' ? 'var(--red)' : a.icon === 'amber' ? 'var(--amber)' : 'var(--purple)'
                  }} />
                  <div className="activity-content">
                    <div className="activity-desc">{a.description}</div>
                    <div className="activity-meta">
                      <span className={`badge ${getTypeBadgeClass(a.action_type)}`} style={{ fontSize: 9, padding: '2px 6px' }}>
                        {a.action_type}
                      </span>
                      <span className="activity-time">{getRelativeTime(a.changed_at)}</span>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Top Outstanding */}
        <div className="card">
          <div className="card-header">
            <span className="card-title">Top Outstanding (To Get)</span>
            <span className="card-link" onClick={() => navigate('tracker')}>View all →</span>
          </div>
          <div className="card-body">
            {(data?.topOutstanding || []).length === 0 ? (
              <div className="empty-state">
                <div className="empty-state-desc">No outstanding amounts</div>
              </div>
            ) : (
              data.topOutstanding.map(p => (
                <div className="list-item" key={p.party_id} onClick={() => navigate('ledger')}>
                  <div className="list-item-main">
                    <div className="list-item-title">{p.party_name}</div>
                    <div className="list-item-sub">{p.party_type}</div>
                  </div>
                  <div className="list-item-right">
                    <div className="list-item-amount text-green">{formatCurrency(p.balance)}</div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Overdue Invoices */}
        {(data?.overdueInvoices || []).length > 0 && (
          <div className="card">
            <div className="card-header">
              <span className="card-title">Invoice Alerts</span>
              <span className="badge badge-red">{data.overdueInvoices.length}</span>
            </div>
            <div className="card-body">
              {data.overdueInvoices.map(inv => (
                <div className="list-item" key={inv.invoice_id} onClick={() => navigate('invoices')}>
                  <div className="list-item-main">
                    <div className="list-item-title font-mono">{inv.invoice_number}</div>
                    <div className="list-item-sub">{inv.party_name} · {formatDate(inv.invoice_date)}</div>
                  </div>
                  <div className="list-item-right">
                    <div className="list-item-amount text-red">{formatCurrency(inv.total_amount)}</div>
                    <span className="badge badge-red" style={{ fontSize: 9 }}>Overdue</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
