import { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useToast } from '../components/Toast'
import * as api from '../lib/api'
import { dmy, money, statusLabel, typeLabel } from '../lib/format'

export default function History() {
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  const toast = useToast()
  const [search, setSearch] = useState(params.get('q') || '')
  const type = params.get('type') || ''
  const status = params.get('status') || ''
  const [rows, setRows] = useState(null)
  const [armed, setArmed] = useState(null) // id waiting for 2nd tap on Delete
  const [busy, setBusy] = useState(false)

  const setFilter = (k, v) => {
    const p = new URLSearchParams(params)
    if (v) p.set(k, v); else p.delete(k)
    setParams(p, { replace: true })
  }

  const load = () =>
    api.listInvoices({ search, type, status }).then(setRows).catch((e) => toast(e.message, 'err'))

  // Wait a moment after typing before searching
  useEffect(() => {
    const h = setTimeout(load, search ? 300 : 0)
    return () => clearTimeout(h)
  }, [search, type, status]) // eslint-disable-line react-hooks/exhaustive-deps

  async function act(fn, msg) {
    setBusy(true)
    try { const r = await fn(); if (msg) toast(msg); return r } catch (e) { toast(e.message, 'err') } finally { setBusy(false) }
  }

  const duplicate = async (r) => {
    const id = await act(() => api.duplicateInvoice(r.id), 'Copy made ✓')
    if (id) navigate(`/edit/${id}`)
  }
  const convert = async (r) => {
    const id = await act(() => api.convertQuotation(r.id), 'Converted to invoice ✓')
    if (id) navigate(`/view/${id}`)
  }
  const markPaid = async (r) => { await act(() => api.setStatus(r.id, 'paid'), 'Marked as paid ✓'); load() }
  const del = async (r) => {
    if (armed !== r.id) { setArmed(r.id); setTimeout(() => setArmed((a) => (a === r.id ? null : a)), 3000); return }
    setArmed(null)
    await act(() => api.deleteInvoice(r.id), 'Deleted')
    load()
  }

  return (
    <div className="page">
      <div className="page-head"><h1>History</h1></div>

      <div className="card filters">
        <input type="search" placeholder="Search name, phone or number…" value={search}
          onChange={(e) => { setSearch(e.target.value); setFilter('q', e.target.value) }} />
        <div className="chips">
          {[['', 'All'], ['quotation', 'Quotations'], ['invoice', 'Invoices']].map(([v, l]) => (
            <button key={v} className={'chip' + (type === v ? ' on' : '')} onClick={() => setFilter('type', v)}>{l}</button>
          ))}
        </div>
        <div className="chips">
          {[['', 'Any status'], ['draft', 'Draft'], ['sent', 'Sent'], ['paid', 'Paid']].map(([v, l]) => (
            <button key={v} className={'chip' + (status === v ? ' on' : '')} onClick={() => setFilter('status', v)}>{l}</button>
          ))}
        </div>
      </div>

      {rows === null && <p className="hint pad">Loading…</p>}
      {rows?.length === 0 && <p className="hint pad">No bills found.</p>}

      <div className="hist-list">
        {rows?.map((r) => (
          <div className="card hist" key={r.id}>
            <Link to={`/view/${r.id}`} className="hist-main">
              <div className="hist-top">
                <b>{r.number}</b>
                <span className={'badge ' + r.type}>{typeLabel(r.type)}</span>
                <span className={'badge st-' + r.status}>{statusLabel(r.status)}</span>
              </div>
              <div className="hist-mid">
                <span>{r.customer_name || <i className="hint">No customer</i>}{r.customer_phone && <span className="hint"> · {r.customer_phone}</span>}</span>
                <b className="amt">{money(r.total)}</b>
              </div>
              <div className="hint">{dmy(r.date)} · {r.item_count} item{r.item_count === 1 ? '' : 's'}
                {Number(r.advance_paid) > 0 && Number(r.balance) > 0 && r.status !== 'paid' && <> · balance {money(r.balance)}</>}
              </div>
            </Link>
            <div className="hist-acts">
              <Link className="btn small" to={`/view/${r.id}`}>Open</Link>
              <Link className="btn small" to={`/edit/${r.id}`}>Edit</Link>
              <button className="btn small" disabled={busy} onClick={() => duplicate(r)}>Duplicate</button>
              {r.type === 'quotation' && <button className="btn small ok" disabled={busy} onClick={() => convert(r)}>Make invoice</button>}
              {r.type === 'invoice' && r.status !== 'paid' && <button className="btn small" disabled={busy} onClick={() => markPaid(r)}>Mark paid</button>}
              <button className={'btn small danger' + (armed === r.id ? ' armed' : '')} disabled={busy} onClick={() => del(r)}>
                {armed === r.id ? 'Sure? Tap again' : 'Delete'}
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
