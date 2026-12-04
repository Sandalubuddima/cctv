import { db, getMeta, setMeta } from './db'
import { todayColombo } from './format'

const TABLES = ['profile', 'products', 'customers', 'invoices', 'invoice_items', 'counters']
const APP = 'cctv-bill'

export async function buildBackup() {
  const tables = {}
  for (const t of TABLES) tables[t] = await db.table(t).toArray()
  return { app: APP, version: 1, exportedAt: new Date().toISOString(), tables }
}

export async function backupFile() {
  const data = await buildBackup()
  const name = `cctv-backup-${todayColombo()}.json`
  const blob = new Blob([JSON.stringify(data)], { type: 'application/json' })
  return { name, blob, data }
}

export async function downloadBackup() {
  const { name, blob } = await backupFile()
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10000)
  await markBackedUp()
  return name
}

export function canShareFiles() {
  try {
    const f = new File(['{}'], 'x.json', { type: 'application/json' })
    return !!(navigator.canShare && navigator.share && navigator.canShare({ files: [f] }))
  } catch { return false }
}

// Returns 'shared' | 'cancelled'
export async function shareBackup() {
  const { name, blob } = await backupFile()
  const file = new File([blob], name, { type: 'application/json' })
  try {
    await navigator.share({ files: [file], title: name, text: 'CCTV Bill backup' })
  } catch (e) {
    if (e?.name === 'AbortError') return 'cancelled'
    throw e
  }
  await markBackedUp()
  return 'shared'
}

export const markBackedUp = () => setMeta('lastBackupAt', new Date().toISOString())
export const lastBackupAt = () => getMeta('lastBackupAt')

// Read + check a backup file. Returns { data, counts } or throws a friendly Error.
export async function readBackupFile(file) {
  let data
  try { data = JSON.parse(await file.text()) } catch { throw new Error('This file is not a backup (cannot read it).') }
  if (!data || data.app !== APP || typeof data.tables !== 'object') throw new Error('This file is not a CCTV Bill backup.')
  for (const t of TABLES) {
    if (data.tables[t] !== undefined && !Array.isArray(data.tables[t])) throw new Error(`Backup is damaged (${t}).`)
  }
  const ids = new Set((data.tables.invoices || []).map((i) => i.id))
  if ((data.tables.invoice_items || []).some((it) => !ids.has(it.invoice_id))) throw new Error('Backup is damaged (bill lines without a bill).')
  const counts = Object.fromEntries(TABLES.map((t) => [t, (data.tables[t] || []).length]))
  return { data, counts }
}

// Replace ALL data with the backup (one transaction: all or nothing)
export async function restoreBackup(data) {
  await db.transaction('rw', TABLES, async () => {
    for (const t of TABLES) {
      await db.table(t).clear()
      const rows = data.tables[t] || []
      if (rows.length) await db.table(t).bulkAdd(rows)
    }
  })
}

export async function currentCounts() {
  const out = {}
  for (const t of TABLES) out[t] = await db.table(t).count()
  return out
}
