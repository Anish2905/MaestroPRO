import { useState } from 'react'
import { api } from '../api'
import { formatCurrency, formatDate, formatAmount } from '../lib/format'

export default function ExportXLS({ toast }) {
  const [loading, setLoading] = useState('')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')

  const exports = [
    { key: 'party-ledger', label: 'Party Ledger', icon: '☰', desc: 'All parties with balances' },
    { key: 'invoice-register', label: 'Invoice Register', icon: '◬', desc: 'All invoices with tax details' },
    { key: 'transaction-log', label: 'Transaction Log', icon: '↕', desc: 'All payments & receipts' },
    { key: 'outstanding', label: 'Outstanding Report', icon: '⊡', desc: 'Ageing analysis' },
    { key: 'party-statement', label: 'Party Statement', icon: '📋', desc: 'Single party account history' },
    { key: 'full-export', label: 'Full Data Export', icon: '↓', desc: 'All data in multiple sheets' },
  ]

  async function downloadExport(type) {
    setLoading(type)
    try {
      const params = {}
      if (dateFrom) params.date_from = dateFrom
      if (dateTo) params.date_to = dateTo
      const res = await api.getExportData(type, params)

      // Generate XLS using SheetJS
      const XLSX = await import('xlsx')
      const wb = XLSX.utils.book_new()

      if (type === 'full-export' && res.data) {
        // Multiple sheets
        if (res.data.parties?.length) {
          const ws = XLSX.utils.json_to_sheet(res.data.parties.map(p => ({
            'Party Name': p.party_name, 'Type': p.party_type, 'GSTIN': p.gstin || '',
            'State': p.state || '', 'Phone': p.phone || '',
            'Opening Balance': (p.opening_balance || 0) / 100
          })))
          XLSX.utils.book_append_sheet(wb, ws, 'Parties')
        }
        if (res.data.invoices?.length) {
          const ws = XLSX.utils.json_to_sheet(res.data.invoices.map(i => ({
            'Invoice #': i.invoice_number, 'Date': formatDate(i.invoice_date),
            'Party': i.party_name, 'Type': i.invoice_type, 'Status': i.status,
            'Subtotal': (i.subtotal || 0) / 100, 'CGST': (i.total_cgst || 0) / 100,
            'SGST': (i.total_sgst || 0) / 100, 'IGST': (i.total_igst || 0) / 100,
            'Total': (i.total_amount || 0) / 100
          })))
          XLSX.utils.book_append_sheet(wb, ws, 'Invoices')
        }
        if (res.data.transactions?.length) {
          const ws = XLSX.utils.json_to_sheet(res.data.transactions.map(t => ({
            'ID': t.txn_id, 'Date': formatDate(t.txn_date),
            'Type': t.txn_type, 'Category': t.category,
            'Party': t.party_name || '', 'Amount': (t.amount || 0) / 100,
            'Remarks': t.remarks || ''
          })))
          XLSX.utils.book_append_sheet(wb, ws, 'Transactions')
        }
        if (res.data.items?.length) {
          const ws = XLSX.utils.json_to_sheet(res.data.items.map(i => ({
            'Item': i.item_name, 'HSN': i.hsn_code || '', 'Unit': i.unit,
            'Purchase Rate': (i.purchase_rate || 0) / 100,
            'Sale Rate': (i.sale_rate || 0) / 100,
            'GST Rate': i.gst_rate + '%', 'Stock': (i.stock_qty || 0) / 1000
          })))
          XLSX.utils.book_append_sheet(wb, ws, 'Items')
        }
      } else if (Array.isArray(res.data)) {
        const formatted = res.data.map(row => {
          const out = {}
          for (const [k, v] of Object.entries(row)) {
            if (k.includes('amount') || k.includes('total') || k.includes('balance') || k.includes('rate') || k === 'amount') {
              out[k] = (Number(v) || 0) / 100
            } else if (k.includes('date') || k.includes('created_at')) {
              out[k] = formatDate(v)
            } else {
              out[k] = v
            }
          }
          return out
        })
        const ws = XLSX.utils.json_to_sheet(formatted)
        XLSX.utils.book_append_sheet(wb, ws, 'Data')
      }

      XLSX.writeFile(wb, `Maestro_${type}_${new Date().toISOString().split('T')[0]}.xlsx`)
      toast?.('Export downloaded!', 'success')
    } catch (err) {
      toast?.(`Export failed: ${err.message}`, 'error')
    } finally {
      setLoading('')
    }
  }

  return (
    <div>
      <div className="section-label">EXPORT TO XLS</div>

      <div className="filter-bar mb-16">
        <input className="form-input" type="date" value={dateFrom} onChange={e => setDateFrom(e.target.value)} placeholder="Date from" />
        <input className="form-input" type="date" value={dateTo} onChange={e => setDateTo(e.target.value)} placeholder="Date to" />
      </div>

      <div className="grid-2">
        {exports.map(exp => (
          <div
            key={exp.key}
            className="card"
            style={{
              padding: 16, cursor: 'pointer',
              border: exp.key === 'full-export' ? '1px dashed var(--accent)' : undefined,
              transition: 'border-color 0.15s'
            }}
            onClick={() => downloadExport(exp.key)}
          >
            <div style={{ fontSize: 20, marginBottom: 8 }}>{exp.icon}</div>
            <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 4 }}>{exp.label}</div>
            <div style={{ fontSize: 11, color: 'var(--muted)', marginBottom: 8 }}>{exp.desc}</div>
            <button className="btn btn-sm btn-full" disabled={loading === exp.key}>
              {loading === exp.key ? 'Generating...' : 'Download XLS'}
            </button>
          </div>
        ))}
      </div>
    </div>
  )
}
