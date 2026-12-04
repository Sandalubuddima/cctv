import { money, dmy, typeLabel } from './format'
import { totals } from './calc'

// Sri Lankan phone -> WhatsApp number. "077 123 4567" -> "94771234567"
export function waNumber(phone) {
  let d = String(phone || '').replace(/\D/g, '')
  if (d.startsWith('00')) d = d.slice(2)
  if (d.startsWith('0')) d = '94' + d.slice(1)
  else if (d.length === 9 && d.startsWith('7')) d = '94' + d
  return d
}

// Customer-facing text ONLY. Never put cost or profit in here.
export function shareText({ invoice, items, customer, profile }) {
  const t = totals(items, invoice.discount, invoice.advance_paid)
  const lines = []
  lines.push(`*${typeLabel(invoice.type).toUpperCase()}*${profile?.business_name ? ' - ' + profile.business_name : ''}`)
  lines.push(`No: ${invoice.number}`)
  lines.push(`Date: ${dmy(invoice.date)}`)
  if (customer?.name) lines.push(`To: ${customer.name}`)
  lines.push('')
  items.filter((i) => Number(i.qty) > 0).forEach((i) => {
    lines.push(`• ${i.name} x${Number(i.qty)} = ${money(i.qty * i.unit_sell)}`)
  })
  lines.push('')
  if (t.discount) {
    lines.push(`Sub total: ${money(t.subtotal)}`)
    lines.push(`Discount: -${money(t.discount)}`)
  }
  lines.push(`*Total: ${money(t.total)}*`)
  if (t.advance) {
    lines.push(`Advance paid: ${money(t.advance)}`)
    lines.push(`*Balance: ${money(t.balance)}*`)
  }
  if (profile?.invoice_footer_note) {
    lines.push('')
    lines.push(profile.invoice_footer_note)
  }
  if (profile?.phone) lines.push(`${profile.business_name || 'Call'}: ${profile.phone}`)
  return lines.join('\n')
}

export function waLink(phone, text) {
  const n = waNumber(phone)
  return `https://wa.me/${n}?text=${encodeURIComponent(text)}`
}

export async function copyToClipboard(text) {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    // Fallback for older phones / non-https
    const ta = document.createElement('textarea')
    ta.value = text
    ta.style.position = 'fixed'
    ta.style.opacity = '0'
    document.body.appendChild(ta)
    ta.select()
    let ok = false
    try { ok = document.execCommand('copy') } catch { ok = false }
    ta.remove()
    return ok
  }
}
