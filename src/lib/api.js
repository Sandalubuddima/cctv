import { supabase } from './supabase'

// Throw a friendly Error when Supabase returns one
function check({ data, error }) {
  if (error) throw new Error(error.message || 'Something went wrong')
  return data
}

async function uid() {
  const { data } = await supabase.auth.getSession()
  return data.session?.user?.id
}

// ---------- Profile ----------
export async function getProfile() {
  const data = check(await supabase.from('profiles').select('*').maybeSingle())
  if (data) return data
  // Profile row missing (user created before the SQL was run) -> create it
  const user_id = await uid()
  return check(await supabase.from('profiles').upsert({ user_id }).select().single())
}

export async function saveProfile(p) {
  const user_id = await uid()
  const row = {
    user_id,
    business_name: p.business_name || '',
    phone: p.phone || '',
    address: p.address || '',
    invoice_footer_note: p.invoice_footer_note || '',
    invoice_prefix: (p.invoice_prefix || 'INV').trim(),
    quotation_prefix: (p.quotation_prefix || 'Q').trim(),
    updated_at: new Date().toISOString(),
  }
  return check(await supabase.from('profiles').upsert(row).select().single())
}

// ---------- Products ----------
export async function listProducts({ includeInactive = false } = {}) {
  let q = supabase.from('products').select('*').order('sort_order').order('name')
  if (!includeInactive) q = q.eq('active', true)
  return check(await q)
}

export async function addProduct(p) {
  return check(await supabase.from('products').insert(cleanProduct(p)).select().single())
}

export async function updateProduct(id, p) {
  return check(await supabase.from('products').update(cleanProduct(p)).eq('id', id).select().single())
}

function cleanProduct(p) {
  const out = {}
  for (const k of ['category', 'name', 'model', 'cost_price', 'sell_price', 'active', 'sort_order']) {
    if (p[k] !== undefined) out[k] = p[k]
  }
  if (out.cost_price !== undefined) out.cost_price = Number(out.cost_price) || 0
  if (out.sell_price !== undefined) out.sell_price = Number(out.sell_price) || 0
  return out
}

export async function bulkIncrease(percent, roundTo = 0) {
  return check(await supabase.rpc('bulk_increase_sell_prices', { p_percent: percent, p_round: roundTo }))
}

export async function loadDefaultProducts() {
  return check(await supabase.rpc('load_default_products'))
}

// ---------- Customers ----------
export async function listCustomers() {
  return check(await supabase.from('customers').select('*').order('name'))
}

export async function saveCustomer(c) {
  const row = { name: c.name.trim(), phone: (c.phone || '').trim(), address: (c.address || '').trim() }
  if (c.notes !== undefined) row.notes = c.notes
  if (c.id) return check(await supabase.from('customers').update(row).eq('id', c.id).select().single())
  return check(await supabase.from('customers').insert(row).select().single())
}

// ---------- Invoices ----------
export async function getInvoice(id) {
  const invoice = check(await supabase.from('invoices').select('*, customer:customers(*)').eq('id', id).single())
  const items = check(await supabase.from('invoice_items').select('*').eq('invoice_id', id).order('sort_order'))
  const { data: converted } = await supabase
    .from('invoices').select('id, number').eq('converted_from_id', id).limit(1)
  let source = null
  if (invoice.converted_from_id) {
    const { data } = await supabase.from('invoices').select('id, number').eq('id', invoice.converted_from_id).maybeSingle()
    source = data
  }
  return { invoice, items, customer: invoice.customer, convertedTo: converted?.[0] || null, source }
}

export async function saveInvoice(payload) {
  return check(await supabase.rpc('save_invoice', { p: payload }))
}

export async function convertQuotation(id) {
  return check(await supabase.rpc('convert_quotation', { p_id: id }))
}

export async function duplicateInvoice(id) {
  return check(await supabase.rpc('duplicate_invoice', { p_id: id }))
}

export async function deleteInvoice(id) {
  // Unlink any invoice made from this quotation first (FK is "set null", so this is automatic)
  return check(await supabase.from('invoices').delete().eq('id', id))
}

export async function setStatus(id, status) {
  return check(await supabase.from('invoices').update({ status, updated_at: new Date().toISOString() }).eq('id', id))
}

export async function listInvoices({ search = '', type = '', status = '', from = '', to = '', limit = 200 } = {}) {
  let q = supabase.from('invoice_list').select('*')
    .order('date', { ascending: false }).order('created_at', { ascending: false }).limit(limit)
  if (type) q = q.eq('type', type)
  if (status) q = q.eq('status', status)
  if (from) q = q.gte('date', from)
  if (to) q = q.lte('date', to)
  // Remove characters that have a special meaning in the filter syntax
  const s = search.replace(/[,()*%\\:"]/g, ' ').trim()
  if (s) q = q.or(`number.ilike.*${s}*,customer_name.ilike.*${s}*,customer_phone.ilike.*${s}*`)
  return check(await q)
}
