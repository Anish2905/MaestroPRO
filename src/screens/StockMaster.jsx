import { useState, useEffect } from 'react'
import { api } from '../api'
import { formatCurrency, formatQty, getTypeBadgeClass, parseToPaise, parseQty, GST_RATES, UNITS } from '../lib/format'

export default function StockMaster({ toast }) {
  const [items, setItems] = useState([])
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(true)
  const [showForm, setShowForm] = useState(false)
  const [editItem, setEditItem] = useState(null)

  const [form, setForm] = useState({
    item_name: '', hsn_code: '', unit: 'PCS', purchase_rate: 0, sale_rate: 0,
    gst_rate: 18, stock_qty: 0, low_stock_threshold: 0, is_service: 0
  })

  useEffect(() => { loadItems() }, [])

  async function loadItems() {
    try {
      const res = await api.getItems({ search })
      setItems(res.data || [])
    } catch { toast?.('Failed to load items', 'error') }
    finally { setLoading(false) }
  }

  useEffect(() => { loadItems() }, [search])

  function openForm(item = null) {
    if (item) {
      setForm({ ...item })
      setEditItem(item)
    } else {
      setForm({ item_name: '', hsn_code: '', unit: 'PCS', purchase_rate: 0, sale_rate: 0, gst_rate: 18, stock_qty: 0, low_stock_threshold: 0, is_service: 0 })
      setEditItem(null)
    }
    setShowForm(true)
  }

  async function saveItem() {
    if (!form.item_name) return toast?.('Item name is required', 'error')
    try {
      if (editItem) {
        await api.updateItem(editItem.item_id, form)
        toast?.('Item updated', 'success')
      } else {
        await api.createItem(form)
        toast?.('Item created', 'success')
      }
      setShowForm(false)
      loadItems()
    } catch (err) { toast?.(err.message, 'error') }
  }

  async function deleteItem(id) {
    if (!confirm('Delete this item?')) return
    try { await api.deleteItem(id); toast?.('Deleted', 'success'); loadItems() }
    catch (err) { toast?.(err.message, 'error') }
  }

  return (
    <div>
      <div className="flex justify-between items-center mb-12">
        <div className="section-label" style={{ margin: 0 }}>ITEMS ({items.length})</div>
        <button className="btn btn-accent btn-sm" onClick={() => openForm()}>+ Add Item</button>
      </div>

      <div className="search-bar">
        <span className="search-bar-icon">⌕</span>
        <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search items or HSN..." />
      </div>

      <div className="card">
        {loading ? <div className="empty-state loading">Loading...</div> : items.length === 0 ? (
          <div className="empty-state">
            <div className="empty-state-icon">⊞</div>
            <div className="empty-state-title">No items</div>
            <div className="empty-state-desc">Add products or services to your inventory</div>
          </div>
        ) : (
          items.map(item => {
            const isLow = !item.is_service && item.stock_qty <= item.low_stock_threshold
            return (
              <div className="list-item" key={item.item_id} onClick={() => openForm(item)}>
                <div className="list-item-main">
                  <div className="list-item-title">{item.item_name}</div>
                  <div className="list-item-sub">
                    {item.hsn_code && <span className="font-mono" style={{ fontSize: 10 }}>HSN: {item.hsn_code}</span>}
                    {' · '}
                    <span className="badge badge-muted">{item.unit}</span>
                    {' · '}
                    <span className="badge badge-blue">{item.gst_rate}% GST</span>
                    {item.is_service ? <span className="badge badge-purple" style={{ marginLeft: 4 }}>Service</span> : null}
                  </div>
                </div>
                <div className="list-item-right">
                  <div className="list-item-amount font-mono">{formatCurrency(item.sale_rate)}</div>
                  {!item.is_service && (
                    <div style={{ fontSize: 10, color: isLow ? 'var(--red)' : 'var(--muted)' }}>
                      Stock: {formatQty(item.stock_qty)} {item.unit}
                      {isLow && ' ⚠'}
                    </div>
                  )}
                </div>
              </div>
            )
          })
        )}
      </div>

      {showForm && (
        <>
          <div className="bottom-sheet-overlay" onClick={() => setShowForm(false)} />
          <div className="bottom-sheet">
            <div className="bottom-sheet-handle" />
            <div className="bottom-sheet-title">{editItem ? 'Edit Item' : 'Add Item'}</div>
            <div className="bottom-sheet-body">
              <div className="form-group">
                <label className="form-label">Item Name *</label>
                <input className="form-input" value={form.item_name} onChange={e => setForm(f => ({ ...f, item_name: e.target.value }))} />
              </div>
              <div className="grid-2">
                <div className="form-group">
                  <label className="form-label">HSN Code</label>
                  <input className="form-input mono" value={form.hsn_code} onChange={e => setForm(f => ({ ...f, hsn_code: e.target.value }))} />
                </div>
                <div className="form-group">
                  <label className="form-label">Unit</label>
                  <select className="form-input" value={form.unit} onChange={e => setForm(f => ({ ...f, unit: e.target.value }))}>
                    {UNITS.map(u => <option key={u} value={u}>{u}</option>)}
                  </select>
                </div>
              </div>
              <div className="grid-2">
                <div className="form-group">
                  <label className="form-label">Purchase Rate (₹)</label>
                  <input className="form-input mono" type="number" step="0.01" value={form.purchase_rate / 100}
                    onChange={e => setForm(f => ({ ...f, purchase_rate: parseToPaise(e.target.value) }))} />
                </div>
                <div className="form-group">
                  <label className="form-label">Sale Rate (₹)</label>
                  <input className="form-input mono" type="number" step="0.01" value={form.sale_rate / 100}
                    onChange={e => setForm(f => ({ ...f, sale_rate: parseToPaise(e.target.value) }))} />
                </div>
              </div>
              <div className="grid-2">
                <div className="form-group">
                  <label className="form-label">GST Rate</label>
                  <select className="form-input" value={form.gst_rate} onChange={e => setForm(f => ({ ...f, gst_rate: Number(e.target.value) }))}>
                    {GST_RATES.map(r => <option key={r} value={r}>{r}%</option>)}
                  </select>
                </div>
                <div className="form-group">
                  <label className="form-label">Stock Qty</label>
                  <input className="form-input mono" type="number" step="0.001" value={form.stock_qty / 1000}
                    onChange={e => setForm(f => ({ ...f, stock_qty: parseQty(e.target.value) }))} />
                </div>
              </div>
              <div className="grid-2">
                <div className="form-group">
                  <label className="form-label">Low Stock Alert</label>
                  <input className="form-input mono" type="number" step="0.001" value={form.low_stock_threshold / 1000}
                    onChange={e => setForm(f => ({ ...f, low_stock_threshold: parseQty(e.target.value) }))} />
                </div>
                <div className="form-group">
                  <label className="form-label">Type</label>
                  <div className="pill-group">
                    <button className={`pill ${!form.is_service ? 'active' : ''}`} onClick={() => setForm(f => ({ ...f, is_service: 0 }))}>Product</button>
                    <button className={`pill ${form.is_service ? 'active' : ''}`} onClick={() => setForm(f => ({ ...f, is_service: 1 }))}>Service</button>
                  </div>
                </div>
              </div>
            </div>
            <div className="bottom-sheet-footer">
              <button className="btn btn-full" onClick={() => setShowForm(false)}>Cancel</button>
              {editItem && <button className="btn btn-red" onClick={() => { deleteItem(editItem.item_id); setShowForm(false) }}>Delete</button>}
              <button className="btn btn-accent btn-full" onClick={saveItem}>{editItem ? 'Update' : 'Add'}</button>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
