import { useState, useEffect } from 'react'
import { api } from '../api'
import { formatDate, getRelativeTime, getTypeBadgeClass } from '../lib/format'

export default function AuditLog({ toast }) {
  const [logs, setLogs] = useState([])
  const [loading, setLoading] = useState(true)
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [filter, setFilter] = useState({ table: '', action: '' })

  useEffect(() => { loadData() }, [page, filter])

  async function loadData() {
    try {
      const params = { page, limit: 30 }
      if (filter.table) params.table = filter.table
      if (filter.action) params.action = filter.action
      const res = await api.getAuditLog(params)
      setLogs(res.data || [])
      setTotal(res.total || 0)
    } catch { toast?.('Failed', 'error') }
    finally { setLoading(false) }
  }

  const totalPages = Math.ceil(total / 30)

  return (
    <div>
      <div className="filter-bar mb-12">
        <select className="form-input" value={filter.table} onChange={e => { setFilter(f => ({ ...f, table: e.target.value })); setPage(1) }}>
          <option value="">All Tables</option>
          <option value="parties">Parties</option>
          <option value="invoices">Invoices</option>
          <option value="transactions">Transactions</option>
          <option value="items">Items</option>
          <option value="balance_overrides">Overrides</option>
          <option value="company">Settings</option>
        </select>
        <select className="form-input" value={filter.action} onChange={e => { setFilter(f => ({ ...f, action: e.target.value })); setPage(1) }}>
          <option value="">All Actions</option>
          <option value="INSERT">INSERT</option>
          <option value="UPDATE">UPDATE</option>
          <option value="DELETE">DELETE</option>
          <option value="OVERRIDE">OVERRIDE</option>
        </select>
      </div>

      <div className="section-label">{total} AUDIT ENTRIES</div>

      <div className="card">
        {loading ? <div className="empty-state loading">Loading...</div> : logs.length === 0 ? (
          <div className="empty-state">
            <div className="empty-state-icon">⏱</div>
            <div className="empty-state-title">No audit entries</div>
          </div>
        ) : (
          <div className="data-table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Time</th>
                  <th>Action</th>
                  <th>Table</th>
                  <th>Record</th>
                  <th>Details</th>
                </tr>
              </thead>
              <tbody>
                {logs.map(log => (
                  <tr key={log.log_id}>
                    <td className="mono" style={{ fontSize: 10, whiteSpace: 'nowrap' }}>
                      {getRelativeTime(log.changed_at)}
                      <div style={{ color: 'var(--muted)', fontSize: 9 }}>{formatDate(log.changed_at)}</div>
                    </td>
                    <td><span className={`badge ${getTypeBadgeClass(log.action_type)}`}>{log.action_type}</span></td>
                    <td style={{ fontSize: 11 }}>{log.table_affected}</td>
                    <td className="mono" style={{ fontSize: 11 }}>#{log.record_id}</td>
                    <td style={{ fontSize: 11, maxWidth: 200, overflow: 'hidden', textOverflow: 'ellipsis' }}>{log.remarks || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {totalPages > 1 && (
        <div className="flex justify-between items-center mt-16">
          <button className="btn btn-sm" disabled={page <= 1} onClick={() => setPage(p => p - 1)}>← Prev</button>
          <span className="text-muted" style={{ fontSize: 11 }}>Page {page} of {totalPages}</span>
          <button className="btn btn-sm" disabled={page >= totalPages} onClick={() => setPage(p => p + 1)}>Next →</button>
        </div>
      )}
    </div>
  )
}
