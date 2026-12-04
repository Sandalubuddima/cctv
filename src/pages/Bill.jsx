import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useAppData } from '../components/AppData'
import { useToast } from '../components/Toast'
import ProductPicker from '../components/ProductPicker'
import CustomerPicker from '../components/CustomerPicker'
import * as api from '../lib/api'
import { totals } from '../lib/calc'
import { money, todayColombo, typeLabel } from '../lib/format'

const DRAFT_KEY = 'cctv_new_bill_draft'
let keySeq = 0
const newKey = () => `k${Date.now()}_${keySeq++}`

function emptyBill(type = 'quotation') {
  return {
    id: null, number: '', type, date: todayColombo(), status: 'draft',
    discount: '', advance_paid: '', notes: '',
    customer: { name: '', phone: '', address: '' },
    items: [],
  }
}

function readDraft() {
  try { return JSON.parse(localStorage.getItem(DRAFT_KEY)) } catch { return null }
}
function writeDraft(b) {
  try { localStorage.setItem(DRAFT_KEY, JSON.stringify(b)) } catch { /* private mode */ }
}
function clearDraft() {
  try { localStorage.removeItem(DRAFT_KEY) } catch { /* ignore */ }
}

export default function Bill() {
  const { id } = useParams()
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const toast = useToast()
  const { products, ownerVisible, unlock } = useAppData()

  const [bill, setBill] = useState(null)
  const [pickerOpen, setPickerOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [confirmClear, setConfirmClear] = useState(false)
  const [showOwner, setShowOwner] = useState(() => {
    try { return localStorage.getItem('cctv_hide_owner') !== '1' } catch { return true }
  })

  // Load: existing bill from DB, or new bill (restoring an unsaved draft if any)
  useEffect(() => {
    let alive = true
    if (id) {
      setBill(null)
      api.getInvoice(id).then(({ invoice, items, customer }) => {
        if (!alive) return
        setBill({
          id: invoice.id, number: invoice.number, type: invoice.type, date: invoice.date,
          status: invoice.status, discount: String(Number(invoice.discount) || ''),
          advance_paid: String(Number(invoice.advance_paid) || ''), notes: invoice.notes || '',
          customer: customer ? { ...customer } : { name: '', phone: '', address: '' },
          items: items.map((it) => ({
            key: newKey(), product_id: it.product_id, name: it.name, model: it.model,
            qty: String(Number(it.qty)), unit_cost: Number(it.unit_cost), unit_sell: String(Number(it.unit_sell)),
          })),
        })
      }).catch((e) => toast(e.message, 'err'))
    } else {
      const wanted = params.get('type') === 'invoice' ? 'invoice' : 'quotation'
      const d = readDraft()
      if (d && d.items?.length) setBill({ ...d, type: params.get('type') ? wanted : d.type })
      else setBill(emptyBill(wanted))
    }
    return () => { alive = false }
  }, [id]) // eslint-disable-line react-hooks/exhaustive-deps

  // Keep an unsaved NEW bill safe if the phone reloads the page
  useEffect(() => {
    if (bill && !bill.id) writeDraft(bill)
  }, [bill])

  const t = useMemo(() => bill ? totals(bill.items, bill.discount, bill.advance_paid) : null, [bill])

  if (!bill) return <div className="center-msg">Loading…</div>

  const update = (patch) => setBill((b) => ({ ...b, ...patch }))
  const updateItem = (key, patch) =>
    setBill((b) => ({ ...b, items: b.items.map((it) => (it.key === key ? { ...it, ...patch } : it)) }))
  const removeItem = (key) => setBill((b) => ({ ...b, items: b.items.filter((it) => it.key !== key) }))

  function addProduct(p) {
    setBill((b) => {
      const ex = b.items.find((it) => it.product_id === p.id)
      if (ex) {
        return { ...b, items: b.items.map((it) => it === ex ? { ...it, qty: String((Number(it.qty) || 0) + 1) } : it) }
      }
      return {
        ...b,
        items: [...b.items, {
          key: newKey(), product_id: p.id, name: p.name, model: p.model || '',
          qty: '1', unit_cost: Number(p.cost_price), unit_sell: String(Number(p.sell_price)),
        }],
      }
    })
    toast(`Added: ${p.name}`)
  }

  function addCustom({ name, cost, sell, qty }) {
    setBill((b) => ({
      ...b,
      items: [...b.items, { key: newKey(), product_id: null, name, model: '', qty: String(qty), unit_cost: cost, unit_sell: String(sell) }],
    }))
    toast(`Added: ${name}`)
  }

  const countFor = (pid) => {
    const it = bill.items.find((x) => x.product_id === pid)
    return it ? Number(it.qty) || 0 : 0
  }

  function toggleOwner() {
    const v = !showOwner
    setShowOwner(v)
    try { localStorage.setItem('cctv_hide_owner', v ? '0' : '1') } catch { /* ignore */ }
  }

  async function save(type, { convert = false } = {}) {
    if (bill.items.length === 0) { toast('Add at least one item first.', 'err'); return }
    if (t.discount > t.subtotal) { toast('Discount is more than the sub total.', 'err'); return }
    setSaving(true)
    try {
      let customer_id = null
      const c = bill.customer
      if (c.name?.trim()) {
        const saved = await api.saveCustomer(c)
        customer_id = saved.id
      }
      const payload = {
        id: bill.id, type, customer_id, date: bill.date, status: bill.status,
        discount: Number(bill.discount) || 0, advance_paid: Number(bill.advance_paid) || 0, notes: bill.notes,
        items: bill.items.map((it) => ({
          product_id: it.product_id, name: it.name, model: it.model,
          qty: Number(it.qty) || 0, unit_cost: Number(it.unit_cost) || 0, unit_sell: Number(it.unit_sell) || 0,
        })),
      }
      let savedId = await api.saveInvoice(payload)
      if (convert) savedId = await api.convertQuotation(savedId)
      if (!bill.id) clearDraft()
      toast(convert ? 'Converted to invoice ✓' : `${typeLabel(type)} saved ✓`)
      navigate(`/view/${savedId}`, { replace: !!bill.id })
    } catch (e) {
      toast(e.message, 'err')
    } finally {
      setSaving(false)
    }
  }

  function clearBill() {
    if (!confirmClear) { setConfirmClear(true); setTimeout(() => setConfirmClear(false), 3000); return }
    clearDraft()
    setBill(emptyBill(bill.type))
    setConfirmClear(false)
  }

  const isNew = !bill.id
  const itemCount = bill.items.length

  return (
    <div className="bill-layout">
      <ProductPicker
        products={products}
        countFor={countFor}
        showCost={ownerVisible}
        onAdd={addProduct}
        onAddCustom={addCustom}
        open={pickerOpen}
        onClose={() => setPickerOpen(false)}
        itemCount={itemCount}
      />

      <div className="bill-main">
        <div className="page-head">
          <h1>{isNew ? 'New bill' : `Edit ${bill.number}`}</h1>
        </div>

        <section className="card">
          <h2>Customer</h2>
          <CustomerPicker value={bill.customer} onChange={(customer) => update({ customer })} />
          <div className="grid2">
            <label>Date<input type="date" value={bill.date} onChange={(e) => update({ date: e.target.value })} /></label>
            <label>Status
              <select value={bill.status} onChange={(e) => update({ status: e.target.value })}>
                <option value="draft">Draft</option>
                <option value="sent">Sent</option>
                <option value="paid">Paid</option>
              </select>
            </label>
          </div>
        </section>

        <section className="card">
          <div className="row-between">
            <h2>Bill ({itemCount})</h2>
            {isNew && itemCount > 0 && (
              <button type="button" className="btn small" onClick={clearBill}>{confirmClear ? 'Sure? Tap again' : 'Clear all'}</button>
            )}
          </div>

          {itemCount === 0 && <p className="hint pad">No items yet. Add cameras / items with the + buttons.</p>}

          <div className="lines">
            {bill.items.map((it, i) => (
              <div className="line" key={it.key}>
                <div className="line-top">
                  <div className="line-name">
                    <b>{i + 1}. {it.name}</b>
                    {it.model && <small>{it.model}</small>}
                  </div>
                  <button type="button" className="x" onClick={() => removeItem(it.key)} aria-label={`Remove ${it.name}`}>×</button>
                </div>
                <div className="line-edit">
                  <label>Qty
                    <div className="stepper">
                      <button type="button" onClick={() => updateItem(it.key, { qty: String(Math.max(0, (Number(it.qty) || 0) - 1)) })} aria-label="Less">−</button>
                      <input type="number" inputMode="decimal" step="any" min="0" value={it.qty}
                        onChange={(e) => updateItem(it.key, { qty: e.target.value })} aria-label="Quantity" />
                      <button type="button" onClick={() => updateItem(it.key, { qty: String((Number(it.qty) || 0) + 1) })} aria-label="More">+</button>
                    </div>
                  </label>
                  <label>Unit price (Rs)
                    <input type="number" inputMode="decimal" step="any" min="0" value={it.unit_sell}
                      onChange={(e) => updateItem(it.key, { unit_sell: e.target.value })} aria-label="Unit price" />
                  </label>
                  <div className="line-total">{money((Number(it.qty) || 0) * (Number(it.unit_sell) || 0))}</div>
                </div>
              </div>
            ))}
          </div>

          <button type="button" className="btn primary big full add-items-btn" onClick={() => setPickerOpen(true)}>
            + Add items
          </button>

          <div className="grid2">
            <label>Discount (Rs)<input type="number" inputMode="decimal" step="any" min="0" placeholder="0" value={bill.discount} onChange={(e) => update({ discount: e.target.value })} /></label>
            <label>Advance paid (Rs)<input type="number" inputMode="decimal" step="any" min="0" placeholder="0" value={bill.advance_paid} onChange={(e) => update({ advance_paid: e.target.value })} /></label>
          </div>

          <div className="totals">
            <div><span>Sub total</span><span>{money(t.subtotal)}</span></div>
            {t.discount > 0 && <div><span>Discount</span><span>- {money(t.discount)}</span></div>}
            <div className="big"><span>Customer total</span><span data-testid="customer-total">{money(t.total)}</span></div>
            {t.advance > 0 && <div><span>Advance paid</span><span>- {money(t.advance)}</span></div>}
            {t.advance > 0 && <div className="bal"><span>Balance</span><span>{money(t.balance)}</span></div>}
          </div>

          {ownerVisible ? (
            <div className={'owner' + (t.profit < 0 ? ' neg' : '')}>
              <button type="button" className="owner-toggle" onClick={toggleOwner}>
                🔒 Owner only {showOwner ? '(tap to hide)' : '(tap to show)'}
              </button>
              {showOwner && (
                <>
                  <div><span>My cost</span><b data-testid="owner-cost">{money(t.cost)}</b></div>
                  <div><span>Profit</span><b className="pf" data-testid="owner-profit">{money(t.profit)}</b></div>
                  <p className="hint">This box never goes on the customer invoice, PDF or WhatsApp.</p>
                </>
              )}
            </div>
          ) : (
            <div className="owner locked">
              <button type="button" className="owner-toggle" onClick={unlock}>🔒 Cost &amp; profit locked — tap to enter PIN</button>
            </div>
          )}

          <label>Notes (shows on invoice)
            <textarea rows={2} value={bill.notes} onChange={(e) => update({ notes: e.target.value })} placeholder="Ex: Work finish in 2 days" />
          </label>
        </section>

        <div className="save-bar">
          {isNew ? (
            <>
              <button type="button" className="btn big" disabled={saving} onClick={() => save('quotation')}>Save as Quotation</button>
              <button type="button" className="btn primary big" disabled={saving} onClick={() => save('invoice')}>Save as Invoice</button>
            </>
          ) : (
            <>
              <button type="button" className="btn primary big" disabled={saving} onClick={() => save(bill.type)}>
                {saving ? 'Saving…' : 'Save changes'}
              </button>
              {bill.type === 'quotation' && (
                <button type="button" className="btn ok big" disabled={saving} onClick={() => save('quotation', { convert: true })}>
                  Save &amp; make Invoice
                </button>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  )
}
