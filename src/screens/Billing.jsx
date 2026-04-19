import { useState, useEffect, useMemo } from 'react'
import { api } from '../api'
import { formatCurrency, formatAmount, parseToPaise, parseQty, formatQty, today, INDIAN_STATES, GST_RATES, UNITS } from '../lib/format'
import { calcLineItemTax, getSupplyType, applyRoundOff, amountInWords, getHsnSummary } from '../lib/tax'

const EMPTY_LINE = { item_id: null, description: '', hsn_code: '', qty: 1000, unit: 'PCS', rate: 0, discount_type: 'percent', discount_value: 0, gst_rate: 18, _search: '' }

export default function Billing({ navigate, triggerRefresh, toast }) {
  const [step, setStep] = useState(1)
  const [parties, setParties] = useState([])
  const [items, setItems] = useState([])
  const [company, setCompany] = useState(null)
  const [saving, setSaving] = useState(false)

  // Step 1 fields
  const [partyId, setPartyId] = useState('')
  const [partySearch, setPartySearch] = useState('')
  const [showPartyDropdown, setShowPartyDropdown] = useState(false)
  const [invoiceType, setInvoiceType] = useState('Sale')
  const [invoiceDate, setInvoiceDate] = useState(today())
  const [placeOfSupply, setPlaceOfSupply] = useState('')

  // Step 2 fields
  const [lineItems, setLineItems] = useState([{ ...EMPTY_LINE }])

  useEffect(() => {
    Promise.all([
      api.getParties().then(r => setParties(r.data || [])),
      api.getItems().then(r => setItems(r.data || [])),
      api.getSettings().then(r => setCompany(r.data || {}))
    ]).catch(() => {})
  }, [])

  const selectedParty = parties.find(p => p.party_id === Number(partyId))

  const supplyType = useMemo(() => {
    if (!company || !selectedParty) return 'Intra'
    const pos = placeOfSupply || selectedParty.state
    return getSupplyType(pos, company.state)
  }, [company, selectedParty, placeOfSupply])

  // Computed line items with tax
  const computedLines = useMemo(() => {
    return lineItems.map(line => {
      try {
        const tax = calcLineItemTax({
          rateInPaise: line.rate,
          qtyX1000: line.qty,
          discountType: line.discount_type,
          discountValue: line.discount_value,
          gstRate: line.gst_rate,
          supplyType
        })
        return { ...line, ...tax }
      } catch {
        return { ...line, taxableAmount: 0, cgst: 0, sgst: 0, igst: 0, lineTotal: 0 }
      }
    })
  }, [lineItems, supplyType])

  // Totals
  const totals = useMemo(() => {
    let subtotal = 0, totalCgst = 0, totalSgst = 0, totalIgst = 0
    for (const l of computedLines) {
      subtotal += l.taxableAmount || 0
      totalCgst += l.cgst || 0
      totalSgst += l.sgst || 0
      totalIgst += l.igst || 0
    }
    const pre = subtotal + totalCgst + totalSgst + totalIgst
    const { roundOff, finalTotal } = applyRoundOff(pre)
    return { subtotal, totalCgst, totalSgst, totalIgst, roundOff, totalAmount: finalTotal }
  }, [computedLines])

  const hsnSummary = useMemo(() => getHsnSummary(computedLines), [computedLines])

  // Party typeahead
  const filteredParties = partySearch
    ? parties.filter(p => p.party_name.toLowerCase().includes(partySearch.toLowerCase()))
    : parties

  function selectParty(p) {
    setPartyId(p.party_id)
    setPartySearch(p.party_name)
    setShowPartyDropdown(false)
    if (p.state) setPlaceOfSupply(p.state)
  }

  // Line item helpers
  function updateLine(idx, field, value) {
    setLineItems(prev => prev.map((l, i) => i === idx ? { ...l, [field]: value } : l))
  }

  function selectItem(idx, item) {
    setLineItems(prev => prev.map((l, i) => i !== idx ? l : {
      ...l,
      item_id: item.item_id,
      description: item.item_name,
      hsn_code: item.hsn_code || '',
      unit: item.unit || 'PCS',
      rate: invoiceType === 'Sale' ? item.sale_rate : item.purchase_rate,
      gst_rate: item.gst_rate || 18,
      _search: item.item_name,
      _showDropdown: false
    }))
  }

  function addLine() {
    setLineItems(prev => [...prev, { ...EMPTY_LINE }])
  }

  function removeLine(idx) {
    if (lineItems.length <= 1) return
    setLineItems(prev => prev.filter((_, i) => i !== idx))
  }

  // Save invoice
  async function saveInvoice(asDraft = false) {
    if (!partyId) return toast?.('Select a party', 'error')
    if (lineItems.some(l => !l.description)) return toast?.('All items need a description', 'error')
    if (lineItems.some(l => l.qty <= 0)) return toast?.('Quantity must be > 0', 'error')

    setSaving(true)
    try {
      const payload = {
        party_id: Number(partyId),
        invoice_date: invoiceDate,
        invoice_type: invoiceType,
        place_of_supply: placeOfSupply || selectedParty?.state,
        line_items: lineItems.map(l => ({
          item_id: l.item_id || null,
          description: l.description,
          hsn_code: l.hsn_code,
          qty: l.qty,
          unit: l.unit,
          rate: l.rate,
          discount_type: l.discount_type,
          discount_value: l.discount_value,
          gst_rate: l.gst_rate
        }))
      }

      const res = await api.createInvoice(payload)
      const invId = res.data.invoice_id

      if (!asDraft) {
        await api.confirmInvoice(invId)
        toast?.(`Invoice ${res.data.invoice_number} confirmed!`, 'success')
      } else {
        toast?.(`Invoice ${res.data.invoice_number} saved as draft`, 'success')
      }

      triggerRefresh?.()
      navigate('invoices')
    } catch (err) {
      toast?.(err.message, 'error')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div>
      {/* Wizard Steps */}
      <div className="wizard-steps mb-16">
        <div className={`wizard-step ${step === 1 ? 'active' : step > 1 ? 'done' : ''}`}>
          <div className="wizard-step-num">{step > 1 ? '✓' : '1'}</div>
          <span>Party</span>
        </div>
        <div className="wizard-line" />
        <div className={`wizard-step ${step === 2 ? 'active' : step > 2 ? 'done' : ''}`}>
          <div className="wizard-step-num">{step > 2 ? '✓' : '2'}</div>
          <span>Items</span>
        </div>
        <div className="wizard-line" />
        <div className={`wizard-step ${step === 3 ? 'active' : ''}`}>
          <div className="wizard-step-num">3</div>
          <span>Review</span>
        </div>
      </div>

      {/* Step 1 — Party & Meta */}
      {step === 1 && (
        <div>
          <div className="section-label">PARTY & INVOICE DETAILS</div>
          <div className="card" style={{ padding: 16 }}>
            <div className="form-group">
              <label className="form-label">Invoice Type</label>
              <div className="pill-group">
                <button className={`pill ${invoiceType === 'Sale' ? 'active' : ''}`} onClick={() => setInvoiceType('Sale')}>Sale</button>
                <button className={`pill ${invoiceType === 'Purchase' ? 'active' : ''}`} onClick={() => setInvoiceType('Purchase')}>Purchase</button>
              </div>
            </div>

            <div className="form-group typeahead-wrap">
              <label className="form-label">Party Name *</label>
              <input
                className="form-input"
                value={partySearch}
                onChange={e => { setPartySearch(e.target.value); setShowPartyDropdown(true); setPartyId('') }}
                onFocus={() => setShowPartyDropdown(true)}
                placeholder="Type to search parties..."
              />
              {showPartyDropdown && filteredParties.length > 0 && (
                <div className="typeahead-dropdown">
                  {filteredParties.slice(0, 8).map(p => (
                    <div key={p.party_id} className="typeahead-option" onClick={() => selectParty(p)}>
                      {p.party_name} <span className={`badge ${getTypeBadgeClass(p.party_type)}`} style={{ marginLeft: 6, fontSize: 9 }}>{p.party_type}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="grid-2">
              <div className="form-group">
                <label className="form-label">Invoice Date</label>
                <input className="form-input mono" type="date" value={invoiceDate} onChange={e => setInvoiceDate(e.target.value)} />
              </div>
              <div className="form-group">
                <label className="form-label">Place of Supply</label>
                <select className="form-input" value={placeOfSupply} onChange={e => setPlaceOfSupply(e.target.value)}>
                  <option value="">Auto from party</option>
                  {INDIAN_STATES.map(s => <option key={s.code} value={s.name}>{s.name}</option>)}
                </select>
              </div>
            </div>

            {selectedParty && (
              <div style={{ padding: '8px 0', fontSize: 11, color: 'var(--muted)' }}>
                Supply: <span className={`badge ${supplyType === 'Intra' ? 'badge-green' : 'badge-blue'}`}>{supplyType}-State</span>
                {supplyType === 'Intra' ? ' → CGST + SGST' : ' → IGST'}
              </div>
            )}
          </div>

          <div style={{ marginTop: 16, display: 'flex', justifyContent: 'flex-end' }}>
            <button className="btn btn-accent" onClick={() => { if (!partyId) { toast?.('Select a party', 'error'); return } setStep(2) }}>
              Next: Add Items →
            </button>
          </div>
        </div>
      )}

      {/* Step 2 — Line Items */}
      {step === 2 && (
        <div>
          <div className="section-label">LINE ITEMS</div>

          {lineItems.map((line, idx) => (
            <div className="line-item-card" key={idx}>
              <div className="line-item-header">
                <span className="line-item-num">Item #{idx + 1}</span>
                {lineItems.length > 1 && (
                  <button className="line-item-delete" onClick={() => removeLine(idx)}>×</button>
                )}
              </div>

              <div className="form-group typeahead-wrap">
                <input
                  className="form-input"
                  value={line._search !== undefined ? line._search : line.description}
                  onChange={e => {
                    updateLine(idx, '_search', e.target.value)
                    updateLine(idx, 'description', e.target.value)
                    updateLine(idx, '_showDropdown', true)
                  }}
                  onFocus={() => updateLine(idx, '_showDropdown', true)}
                  onBlur={() => setTimeout(() => updateLine(idx, '_showDropdown', false), 200)}
                  placeholder="Item name..."
                />
                {line._showDropdown && line._search && (
                  <div className="typeahead-dropdown">
                    {items.filter(it => it.item_name.toLowerCase().includes((line._search || '').toLowerCase())).slice(0, 6).map(it => (
                      <div key={it.item_id} className="typeahead-option" onClick={() => selectItem(idx, it)}>
                        {it.item_name} {it.hsn_code && <span className="text-muted" style={{ fontSize: 10 }}>HSN: {it.hsn_code}</span>}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="line-item-grid">
                <div className="form-group">
                  <label className="form-label">HSN</label>
                  <input className="form-input mono" value={line.hsn_code} onChange={e => updateLine(idx, 'hsn_code', e.target.value)} placeholder="HSN" />
                </div>
                <div className="form-group">
                  <label className="form-label">GST %</label>
                  <select className="form-input" value={line.gst_rate} onChange={e => updateLine(idx, 'gst_rate', Number(e.target.value))}>
                    {GST_RATES.map(r => <option key={r} value={r}>{r}%</option>)}
                  </select>
                </div>
                <div className="form-group">
                  <label className="form-label">Qty</label>
                  <input className="form-input mono" type="number" step="0.001" value={line.qty / 1000}
                    onChange={e => updateLine(idx, 'qty', parseQty(e.target.value))} />
                </div>
                <div className="form-group">
                  <label className="form-label">Unit</label>
                  <select className="form-input" value={line.unit} onChange={e => updateLine(idx, 'unit', e.target.value)}>
                    {UNITS.map(u => <option key={u} value={u}>{u}</option>)}
                  </select>
                </div>
                <div className="form-group">
                  <label className="form-label">Rate (₹)</label>
                  <input className="form-input mono" type="number" step="0.01" value={line.rate / 100}
                    onChange={e => updateLine(idx, 'rate', parseToPaise(e.target.value))} />
                </div>
                <div className="form-group">
                  <label className="form-label">Discount</label>
                  <div style={{ display: 'flex', gap: 4 }}>
                    <input className="form-input mono" type="number" style={{ flex: 1 }}
                      value={line.discount_type === 'percent' ? line.discount_value : line.discount_value / 100}
                      onChange={e => updateLine(idx, 'discount_value', line.discount_type === 'percent' ? Number(e.target.value) : parseToPaise(e.target.value))} />
                    <select className="form-input" style={{ width: 52 }} value={line.discount_type}
                      onChange={e => { updateLine(idx, 'discount_type', e.target.value); updateLine(idx, 'discount_value', 0) }}>
                      <option value="percent">%</option>
                      <option value="flat">₹</option>
                    </select>
                  </div>
                </div>
              </div>

              <div className="line-item-total">
                Amount: {formatCurrency(computedLines[idx]?.lineTotal || 0)}
              </div>
            </div>
          ))}

          <button className="btn btn-full mb-16" onClick={addLine} style={{ borderStyle: 'dashed' }}>+ Add Item</button>

          {/* Sticky Footer */}
          <div className="sticky-footer">
            <div>
              <div className="sticky-footer-label">Subtotal</div>
              <div className="sticky-footer-amount">{formatCurrency(totals.subtotal)}</div>
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <button className="btn" onClick={() => setStep(1)}>← Back</button>
              <button className="btn btn-accent" onClick={() => setStep(3)}>Review →</button>
            </div>
          </div>
        </div>
      )}

      {/* Step 3 — Review & Save */}
      {step === 3 && (
        <div>
          <div className="section-label">INVOICE SUMMARY</div>

          {/* Invoice header info */}
          <div className="card mb-12">
            <div className="card-body">
              <div className="grid-2" style={{ fontSize: 12 }}>
                <div><span className="text-muted">Party:</span> {selectedParty?.party_name}</div>
                <div><span className="text-muted">Type:</span> <span className={`badge ${invoiceType === 'Sale' ? 'badge-blue' : 'badge-red'}`}>{invoiceType}</span></div>
                <div><span className="text-muted">Date:</span> <span className="font-mono">{invoiceDate}</span></div>
                <div><span className="text-muted">Supply:</span> <span className={`badge ${supplyType === 'Intra' ? 'badge-green' : 'badge-blue'}`}>{supplyType}</span></div>
              </div>
            </div>
          </div>

          {/* Line items summary table */}
          <div className="card mb-12">
            <div className="data-table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>#</th><th>Description</th><th>HSN</th><th className="right">Qty</th><th className="right">Rate</th><th className="right">Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {computedLines.map((l, i) => (
                    <tr key={i}>
                      <td className="mono">{i + 1}</td>
                      <td>{l.description}</td>
                      <td className="mono">{l.hsn_code}</td>
                      <td className="right mono">{formatQty(l.qty)} {l.unit}</td>
                      <td className="right mono">{formatCurrency(l.rate)}</td>
                      <td className="right mono">{formatCurrency(l.taxableAmount)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Tax summary */}
          <div className="invoice-summary mb-12">
            <div className="summary-row">
              <span className="label">Subtotal</span>
              <span className="value">{formatCurrency(totals.subtotal)}</span>
            </div>
            {supplyType === 'Intra' ? (
              <>
                <div className="summary-row">
                  <span className="label">CGST</span>
                  <span className="value">{formatCurrency(totals.totalCgst)}</span>
                </div>
                <div className="summary-row">
                  <span className="label">SGST</span>
                  <span className="value">{formatCurrency(totals.totalSgst)}</span>
                </div>
              </>
            ) : (
              <div className="summary-row">
                <span className="label">IGST</span>
                <span className="value">{formatCurrency(totals.totalIgst)}</span>
              </div>
            )}
            {totals.roundOff !== 0 && (
              <div className="summary-row">
                <span className="label">Round Off</span>
                <span className="value">{totals.roundOff > 0 ? '+' : ''}{formatCurrency(totals.roundOff)}</span>
              </div>
            )}
            <div className="summary-row highlight">
              <span className="label">TOTAL</span>
              <span className="value">{formatCurrency(totals.totalAmount)}</span>
            </div>
          </div>

          {/* Amount in words */}
          <div className="card mb-12">
            <div className="card-body" style={{ fontSize: 11, fontStyle: 'italic', color: 'var(--muted)' }}>
              {amountInWords(totals.totalAmount)}
            </div>
          </div>

          {/* HSN Summary */}
          {hsnSummary.length > 0 && (
            <div className="card mb-12">
              <div className="card-header"><span className="card-title">HSN-wise Tax Summary</span></div>
              <div className="data-table-wrap">
                <table className="data-table">
                  <thead>
                    <tr><th>HSN</th><th className="right">Taxable</th>
                      {supplyType === 'Intra' ? <><th className="right">CGST</th><th className="right">SGST</th></> : <th className="right">IGST</th>}
                      <th className="right">Total Tax</th>
                    </tr>
                  </thead>
                  <tbody>
                    {hsnSummary.map((h, i) => (
                      <tr key={i}>
                        <td className="mono">{h.hsn_code}</td>
                        <td className="right mono">{formatCurrency(h.taxable_value)}</td>
                        {supplyType === 'Intra' ? (
                          <><td className="right mono">{formatCurrency(h.cgst)}</td><td className="right mono">{formatCurrency(h.sgst)}</td></>
                        ) : (
                          <td className="right mono">{formatCurrency(h.igst)}</td>
                        )}
                        <td className="right mono">{formatCurrency(h.total_tax)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Actions */}
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button className="btn" onClick={() => setStep(2)}>← Back to Items</button>
            <button className="btn btn-full" onClick={() => saveInvoice(true)} disabled={saving}>Save as Draft</button>
            <button className="btn btn-accent btn-full btn-lg" onClick={() => saveInvoice(false)} disabled={saving}>
              {saving ? 'Saving...' : '✓ Confirm & Save'}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

function getTypeBadgeClass(type) {
  const map = { 'Vendor': 'badge-red', 'Customer': 'badge-green', 'Both': 'badge-blue' }
  return map[type] || 'badge-muted'
}
