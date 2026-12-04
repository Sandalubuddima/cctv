import { db, newId, DEFAULT_PROFILE, defaultProductRows } from './db'
import { round2, todayColombo } from './format'

const nowIso = () => new Date().toISOString()
const n = (v) => round2(Math.max(0, Number(v) || 0))

// ---------- Profile ----------
export async function getProfile() {
  const p = await db.profile.get('main')
  if (p) return { ...DEFAULT_PROFILE, ...p }
  await db.profile.put({ ...DEFAULT_PROFILE })
  return { ...DEFAULT_PROFILE }
}

export async function saveProfile(p) {
  const row = {
    id: 'main',
    business_name: (p.business_name || '').trim(),
    phone: (p.phone || '').trim(),
    address: (p.address || '').trim(),
    invoice_footer_note: p.invoice_footer_note || '',
    invoice_prefix: (p.invoice_prefix || '').trim() || 'INV',
    quotation_prefix: (p.quotation_prefix || '').trim() || 'Q',
    updated_at: nowIso(),
  }
  await db.profile.put(row)
  return row
}

// ---------- Products ----------
const outProduct = (p) => ({ ...p, active: !!p.active })

export async function listProducts({ includeInactive = false } = {}) {
  let list = await db.products.orderBy('sort_order').toArray()
  if (!includeInactive) list = list.filter((p) => p.active)
  return list.map(outProduct)
}

function cleanProduct(p) {
  const out = {}
  for (const k of ['category', 'name', 'model', 'sort_order']) if (p[k] !== undefined) out[k] = p[k]
  if (p.cost_price !== undefined) out.cost_price = n(p.cost_price)
  if (p.sell_price !== undefined) out.sell_price = n(p.sell_price)
  if (p.active !== undefined) out.active = p.active ? 1 : 0
  return out
}

export async function addProduct(p) {
  const row = { id: newId(), category: 'Other', model: '', cost_price: 0, sell_price: 0, active: 1, sort_order: 0, created_at: nowIso(), ...cleanProduct(p) }
  await db.products.add(row)
  return outProduct(row)
}

export async function updateProduct(id, p) {
  await db.products.update(id, cleanProduct(p))
  return outProduct(await db.products.get(id))
}

// percent can be negative. roundTo: 0 = keep cents, 10 = nearest Rs 10, 100 = nearest Rs 100
export async function bulkIncrease(percent, roundTo = 0) {
  const f = 1 + Number(percent) / 100
  let count = 0
  await db.transaction('rw', db.products, async () => {
    await db.products.toCollection().modify((p) => {
      const v = p.sell_price * f
      p.sell_price = Math.max(0, roundTo > 0 ? Math.round(v / roundTo) * roundTo : round2(v))
      count++
    })
  })
  return count
}

export async function loadDefaultProducts() {
  if ((await db.products.count()) > 0) return 0
  const rows = defaultProductRows()
  await db.products.bulkAdd(rows)
  return rows.length
}

// ---------- Customers ----------
export async function listCustomers() {
  return db.customers.orderBy('name').toArray()
}

export async function saveCustomer(c) {
  const row = { name: c.name.trim(), phone: (c.phone || '').trim(), address: (c.address || '').trim() }
  if (c.notes !== undefined) row.notes = c.notes
  if (c.id && (await db.customers.get(c.id))) {
    await db.customers.update(c.id, row)
    return db.customers.get(c.id)
  }
  const full = { id: newId(), notes: '', created_at: nowIso(), ...row }
  await db.customers.add(full)
  return full
}

// ---------- Invoices ----------
// Q-2612-0001: prefix, YYMM of the bill date, running number for that type + month
async function nextNumber(type, date) {
  const prof = await getProfile()
  const prefix = type === 'quotation' ? prof.quotation_prefix || 'Q' : prof.invoice_prefix || 'INV'
  const period = String(date).slice(2, 4) + String(date).slice(5, 7)
  const id = `${type}:${period}`
  const row = await db.counters.get(id)
  let last = row ? row.last_no : 0
  let number
  // skip numbers that already exist (e.g. after a restore or prefix change)
  do {
    last++
    number = `${prefix}-${period}-${String(last).padStart(4, '0')}`
  } while (await db.invoices.where('number').equals(number).count())
  await db.counters.put({ id, last_no: last })
  return number
}

const TX_TABLES = ['invoices', 'invoice_items', 'counters', 'profile', 'customers']

// Save the whole bill (header + lines) in one transaction. Creates if no id.
export async function saveInvoice(p) {
  return db.transaction('rw', TX_TABLES, async () => {
    let id = p.id
    const header = {
      customer_id: p.customer_id || null,
      date: p.date || todayColombo(),
      discount: n(p.discount),
      advance_paid: n(p.advance_paid),
      status: p.status || 'draft',
      notes: p.notes || '',
      updated_at: nowIso(),
    }
    if (!id) {
      id = newId()
      const type = p.type === 'invoice' ? 'invoice' : 'quotation'
      await db.invoices.add({
        id, type, number: await nextNumber(type, header.date), converted_from_id: null, created_at: nowIso(), ...header,
      })
    } else {
      if (!(await db.invoices.get(id))) throw new Error('Bill not found')
      await db.invoices.update(id, header)
      await db.invoice_items.where('invoice_id').equals(id).delete()
    }
    await db.invoice_items.bulkAdd((p.items || []).map((x, i) => ({
      id: newId(), invoice_id: id, product_id: x.product_id || null,
      name: x.name || '', model: x.model || '',
      qty: round2(Math.max(0, Number(x.qty) || 0)), unit_cost: n(x.unit_cost), unit_sell: n(x.unit_sell), sort_order: i + 1,
    })))
    return id
  })
}

async function copyInvoice(srcId, type, link) {
  return db.transaction('rw', TX_TABLES, async () => {
    const src = await db.invoices.get(srcId)
    if (!src) throw new Error('Bill not found')
    const id = newId()
    const date = todayColombo()
    await db.invoices.add({
      id, type, number: await nextNumber(type, date), customer_id: src.customer_id, date,
      discount: src.discount, advance_paid: src.advance_paid, status: 'draft', notes: src.notes,
      converted_from_id: link ? src.id : null, created_at: nowIso(), updated_at: nowIso(),
    })
    const items = await db.invoice_items.where('invoice_id').equals(srcId).toArray()
    await db.invoice_items.bulkAdd(items.map((it) => ({ ...it, id: newId(), invoice_id: id })))
    return id
  })
}

// One tap: quotation -> invoice. If already converted, returns that invoice.
export async function convertQuotation(id) {
  const q = await db.invoices.get(id)
  if (!q) throw new Error('Quotation not found')
  if (q.type !== 'quotation') throw new Error('This is already an invoice')
  const existing = await db.invoices.where('converted_from_id').equals(id).first()
  if (existing) return existing.id
  return copyInvoice(id, 'invoice', true)
}

export async function duplicateInvoice(id) {
  const src = await db.invoices.get(id)
  if (!src) throw new Error('Bill not found')
  return copyInvoice(id, src.type, false)
}

export async function deleteInvoice(id) {
  await db.transaction('rw', db.invoices, db.invoice_items, async () => {
    await db.invoice_items.where('invoice_id').equals(id).delete()
    await db.invoices.delete(id)
    // invoices made from this quotation stay, just unlinked
    await db.invoices.where('converted_from_id').equals(id).modify({ converted_from_id: null })
  })
}

export async function setStatus(id, status) {
  await db.invoices.update(id, { status, updated_at: nowIso() })
}

export async function getInvoice(id) {
  const invoice = await db.invoices.get(id)
  if (!invoice) throw new Error('Bill not found')
  const items = (await db.invoice_items.where('invoice_id').equals(id).toArray()).sort((a, b) => a.sort_order - b.sort_order)
  const customer = invoice.customer_id ? (await db.customers.get(invoice.customer_id)) || null : null
  const conv = await db.invoices.where('converted_from_id').equals(id).first()
  let source = null
  if (invoice.converted_from_id) {
    const s = await db.invoices.get(invoice.converted_from_id)
    if (s) source = { id: s.id, number: s.number }
  }
  return { invoice, items, customer, convertedTo: conv ? { id: conv.id, number: conv.number } : null, source }
}

// List with customer + totals (sub total, total, cost, profit, balance)
export async function listInvoices({ search = '', type = '', status = '', from = '', to = '', limit = 200 } = {}) {
  let list = await db.invoices.toArray()
  if (type) list = list.filter((i) => i.type === type)
  if (status) list = list.filter((i) => i.status === status)
  if (from) list = list.filter((i) => i.date >= from)
  if (to) list = list.filter((i) => i.date <= to)

  const custs = new Map((await db.customers.toArray()).map((c) => [c.id, c]))
  const s = search.toLowerCase().trim()
  const sDigits = s.replace(/\D/g, '')
  if (s) {
    list = list.filter((i) => {
      const c = custs.get(i.customer_id)
      return i.number.toLowerCase().includes(s) ||
        (c && c.name.toLowerCase().includes(s)) ||
        (c && sDigits.length >= 3 && c.phone.replace(/\D/g, '').includes(sDigits))
    })
  }
  list.sort((a, b) => (b.date + b.created_at).localeCompare(a.date + a.created_at))
  list = list.slice(0, limit)

  const ids = list.map((i) => i.id)
  const items = ids.length ? await db.invoice_items.where('invoice_id').anyOf(ids).toArray() : []
  const agg = new Map()
  for (const it of items) {
    const a = agg.get(it.invoice_id) || { sub: 0, cost: 0, count: 0 }
    a.sub += it.qty * it.unit_sell
    a.cost += it.qty * it.unit_cost
    a.count++
    agg.set(it.invoice_id, a)
  }
  return list.map((i) => {
    const a = agg.get(i.id) || { sub: 0, cost: 0, count: 0 }
    const c = custs.get(i.customer_id)
    const subtotal = round2(a.sub)
    const total = round2(subtotal - i.discount)
    return {
      ...i,
      customer_name: c?.name || '', customer_phone: c?.phone || '',
      subtotal, total, total_cost: round2(a.cost), profit: round2(total - a.cost),
      balance: round2(total - i.advance_paid), item_count: a.count,
    }
  })
}
