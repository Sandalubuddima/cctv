import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useAppData } from '../components/AppData'
import { useToast } from '../components/Toast'
import * as api from '../lib/api'
import { totals } from '../lib/calc'
import { dmy, money, statusLabel, typeLabel } from '../lib/format'
import { copyToClipboard, shareText, waLink } from '../lib/share'

export default function InvoiceView() {
  const { id } = useParams()
  const navigate = useNavigate()
  const toast = useToast()
  const { profile } = useAppData()
  const [data, setData] = useState(null)
  const [busy, setBusy] = useState(false)

  const load = () => api.getInvoice(id).then(setData).catch((e) => toast(e.message, 'err'))
  useEffect(() => { setData(null); load() }, [id]) // eslint-disable-line react-hooks/exhaustive-deps

  if (!data) return <div className="center-msg">Loading…</div>

  const { invoice, items, customer, convertedTo, source } = data
  const shown = items.filter((i) => Number(i.qty) > 0)
  const t = totals(shown, invoice.discount, invoice.advance_paid)
  const text = shareText({ invoice, items: shown, customer, profile })

  async function run(fn) {
    setBusy(true)
    try { await fn() } catch (e) { toast(e.message, 'err') } finally { setBusy(false) }
  }

  const convert = () => run(async () => {
    const newId = await api.convertQuotation(invoice.id)
    toast('Converted to invoice ✓')
    navigate(`/view/${newId}`)
  })

  const markPaid = () => run(async () => {
    await api.setStatus(invoice.id, 'paid')
    toast('Marked as paid ✓')
    await load()
  })

  const shareWhatsApp = () => {
    // Opening in a new tab must happen right away (phones block delayed popups)
    window.open(waLink(customer?.phone, text), '_blank', 'noopener')
    if (invoice.status === 'draft') api.setStatus(invoice.id, 'sent').then(load).catch(() => {})
  }

  const copy = async () => {
    const ok = await copyToClipboard(text)
    toast(ok ? 'Copied ✓ Paste in WhatsApp / SMS' : 'Could not copy', ok ? 'ok' : 'err')
  }

  return (
    <div className="view-page">
      <div className="action-bar no-print">
        <div className="action-title">
          <b>{invoice.number}</b>
          <span className={'badge ' + invoice.type}>{typeLabel(invoice.type)}</span>
          <span className={'badge st-' + invoice.status}>{statusLabel(invoice.status)}</span>
        </div>
        {source && <p className="hint">Made from quotation <Link to={`/view/${source.id}`}>{source.number}</Link></p>}
        {convertedTo && <p className="hint">Already converted → <Link to={`/view/${convertedTo.id}`}>{convertedTo.number}</Link></p>}
        <div className="actions">
          <button className="btn primary" onClick={() => window.print()}>🖨 Print / PDF</button>
          <button className="btn ok" onClick={shareWhatsApp}>WhatsApp</button>
          <button className="btn" onClick={copy}>Copy text</button>
          <Link className="btn" to={`/edit/${invoice.id}`}>✏️ Edit</Link>
          {invoice.type === 'quotation' && !convertedTo && (
            <button className="btn ok" disabled={busy} onClick={convert}>➜ Make Invoice</button>
          )}
          {invoice.type === 'invoice' && invoice.status !== 'paid' && (
            <button className="btn" disabled={busy} onClick={markPaid}>✓ Mark paid</button>
          )}
        </div>
        <p className="hint">On iPhone: Print → pinch out the preview → Share → Save to Files to get a PDF.</p>
      </div>

      {/* ===== CUSTOMER DOCUMENT (this is what prints). No cost / profit here. ===== */}
      <article className="doc" id="invoice-doc">
        <header className="doc-head">
          <div>
            <h1>{profile.business_name || 'Your Business Name'}</h1>
            {profile.address && <div>{profile.address}</div>}
            {profile.phone && <div>Tel: {profile.phone}</div>}
          </div>
          <div className="doc-meta">
            <h2>{typeLabel(invoice.type).toUpperCase()}</h2>
            <div>No: <b>{invoice.number}</b></div>
            <div>Date: {dmy(invoice.date)}</div>
          </div>
        </header>

        <div className="doc-to">
          <div className="lbl">{invoice.type === 'invoice' ? 'Bill to' : 'Quotation for'}</div>
          <b>{customer?.name || '—'}</b>
          {customer?.address && <div>{customer.address}</div>}
          {customer?.phone && <div>{customer.phone}</div>}
        </div>

        <table className="doc-table">
          <thead>
            <tr><th className="c">#</th><th>Description</th><th className="num">Qty</th><th className="num">Unit price</th><th className="num">Amount</th></tr>
          </thead>
          <tbody>
            {shown.map((it, i) => (
              <tr key={it.id}>
                <td className="c">{i + 1}</td>
                <td>{it.name}{it.model && <div className="model">{it.model}</div>}</td>
                <td className="num">{Number(it.qty)}</td>
                <td className="num">{money(it.unit_sell)}</td>
                <td className="num">{money(it.qty * it.unit_sell)}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <table className="doc-totals">
          <tbody>
            <tr><td>Sub total</td><td className="num">{money(t.subtotal)}</td></tr>
            {t.discount > 0 && <tr><td>Discount</td><td className="num">- {money(t.discount)}</td></tr>}
            <tr className="grand"><td>TOTAL</td><td className="num">{money(t.total)}</td></tr>
            {t.advance > 0 && <tr><td>Advance paid</td><td className="num">- {money(t.advance)}</td></tr>}
            {t.advance > 0 && <tr className="grand"><td>Balance due</td><td className="num">{money(t.balance)}</td></tr>}
            {invoice.status === 'paid' && invoice.type === 'invoice' && <tr><td colSpan={2} className="paid-stamp">PAID</td></tr>}
          </tbody>
        </table>

        {invoice.notes && <div className="doc-notes"><b>Notes:</b> {invoice.notes}</div>}
        {profile.invoice_footer_note && <div className="doc-foot">{profile.invoice_footer_note}</div>}

        <div className="doc-sign">
          <div>Customer signature</div>
          <div>Authorized signature</div>
        </div>
      </article>
    </div>
  )
}
