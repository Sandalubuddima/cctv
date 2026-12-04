// Money: "Rs 12,345.00"
export function money(n) {
  const v = Number(n) || 0
  const s = Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  return (v < 0 ? '- Rs ' : 'Rs ') + s
}

// "2026-12-03" -> "03/12/2026"
export function dmy(iso) {
  if (!iso) return ''
  const [y, m, d] = String(iso).slice(0, 10).split('-')
  return `${d}/${m}/${y}`
}

// Today's date in Sri Lanka as "YYYY-MM-DD"
export function todayColombo() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Colombo', year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(new Date())
}

// First and last day of the current Sri Lanka month as "YYYY-MM-DD"
export function monthRangeColombo() {
  const today = todayColombo()
  const [y, m] = today.split('-').map(Number)
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate()
  const mm = String(m).padStart(2, '0')
  return { from: `${y}-${mm}-01`, to: `${y}-${mm}-${String(last).padStart(2, '0')}`, label: monthName(m) + ' ' + y }
}

function monthName(m) {
  return ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August',
    'September', 'October', 'November', 'December'][m - 1]
}

export const num = (v) => {
  const n = parseFloat(v)
  return Number.isFinite(n) && n > 0 ? n : 0
}

export const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100

export const typeLabel = (t) => (t === 'invoice' ? 'Invoice' : 'Quotation')
export const statusLabel = (s) => ({ draft: 'Draft', sent: 'Sent', paid: 'Paid' }[s] || s)
