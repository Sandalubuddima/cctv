import Dexie from 'dexie'
import { DEFAULT_PRODUCTS } from './seedProducts'

// Everything lives in this browser, in IndexedDB.
export const db = new Dexie('cctv-bill')

db.version(1).stores({
  // key: 'main' -> business details
  profile: 'id',
  products: 'id, sort_order, category, active',
  customers: 'id, name, phone',
  invoices: 'id, &number, type, status, date, customer_id, converted_from_id, created_at',
  invoice_items: 'id, invoice_id',
  // running bill number per type + month: id = 'quotation:2612'
  counters: 'id',
  // app settings: pin, lastBackupAt …
  meta: 'key',
})

export const DEFAULT_PROFILE = {
  id: 'main',
  business_name: '',
  phone: '',
  address: '',
  invoice_footer_note: 'Cameras walata 3 year warranty (activate karapu dawase indan). Thank you!',
  invoice_prefix: 'INV',
  quotation_prefix: 'Q',
}

export function newId() {
  if (globalThis.crypto?.randomUUID) return crypto.randomUUID()
  return 'id-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 12)
}

export function defaultProductRows() {
  const now = new Date().toISOString()
  return DEFAULT_PRODUCTS.map(([category, name, model, cost, sell], i) => ({
    id: newId(), category, name, model, cost_price: cost, sell_price: sell,
    active: 1, sort_order: (i + 1) * 10, created_at: now,
  }))
}

// First open: add business profile + the 38 default products
db.on('populate', (tx) => {
  tx.table('profile').add({ ...DEFAULT_PROFILE })
  tx.table('products').bulkAdd(defaultProductRows())
})

export async function getMeta(key, fallback = null) {
  const row = await db.meta.get(key)
  return row ? row.value : fallback
}
export const setMeta = (key, value) => db.meta.put({ key, value })
