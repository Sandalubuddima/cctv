import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAppData } from '../components/AppData'
import { useToast } from '../components/Toast'
import * as api from '../lib/api'
import { lastBackupAt } from '../lib/backup'
import { dmy, money, monthRangeColombo, statusLabel, typeLabel } from '../lib/format'

export default function Dashboard() {
  const { profile, ownerVisible, unlock } = useAppData()
  const toast = useToast()
  const [rows, setRows] = useState(null)
  const [recent, setRecent] = useState([])
  const [backupAge, setBackupAge] = useState(null) // days, Infinity = never
  const range = monthRangeColombo()

  useEffect(() => {
    api.listInvoices({ from: range.from, to: range.to, limit: 1000 }).then(setRows).catch((e) => toast(e.message, 'err'))
    api.listInvoices({ limit: 5 }).then(setRecent).catch(() => {})
    lastBackupAt().then((at) => setBackupAge(at ? (Date.now() - new Date(at).getTime()) / 86400000 : Infinity))
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const inv = (rows || []).filter((r) => r.type === 'invoice')
  const sales = inv.reduce((a, r) => a + Number(r.total), 0)
  const profit = inv.reduce((a, r) => a + Number(r.profit), 0)
  const unpaid = inv.filter((r) => r.status !== 'paid').reduce((a, r) => a + Number(r.balance), 0)
  const quotes = (rows || []).filter((r) => r.type === 'quotation').length

  return (
    <div className="page">
      <div className="page-head">
        <h1>{profile.business_name || 'CCTV Bill'}</h1>
      </div>

      {backupAge !== null && backupAge > 7 && recent.length > 0 && (
        <Link to="/settings#backup" className="backup-remind" data-testid="backup-reminder">
          💾 {backupAge === Infinity ? 'No backup yet.' : `Last backup ${Math.floor(backupAge)} days ago.`} Tap to back up now.
        </Link>
      )}

      <div className="quick">
        <Link to="/new?type=quotation" className="btn big">+ New Quotation</Link>
        <Link to="/new?type=invoice" className="btn primary big">+ New Invoice</Link>
      </div>

      <h2 className="sec">This month · {range.label}</h2>
      <div className="stats">
        <div className="stat"><span>Total sales</span><b data-testid="stat-sales">{rows ? money(sales) : '…'}</b></div>
        {ownerVisible ? (
          <div className={'stat owner-stat' + (profit < 0 ? ' neg' : '')}><span>Total profit 🔒</span><b data-testid="stat-profit">{rows ? money(profit) : '…'}</b></div>
        ) : (
          <button type="button" className="stat owner-stat locked" onClick={unlock}><span>Total profit</span><b>🔒 Tap for PIN</b></button>
        )}
        <div className="stat"><span>Invoices</span><b data-testid="stat-count">{rows ? inv.length : '…'}</b></div>
        <div className="stat"><span>Quotations</span><b>{rows ? quotes : '…'}</b></div>
      </div>
      {unpaid > 0 && <p className="hint">Not paid yet (this month): <b>{money(unpaid)}</b></p>}

      <div className="row-between"><h2 className="sec">Recent bills</h2><Link to="/history" className="link">See all</Link></div>
      {recent.length === 0 && <p className="hint pad">No bills yet. Tap “New Quotation” to start.</p>}
      {recent.map((r) => (
        <Link key={r.id} to={`/view/${r.id}`} className="card hist-mini">
          <div><b>{r.number}</b> <span className={'badge ' + r.type}>{typeLabel(r.type)}</span> <span className={'badge st-' + r.status}>{statusLabel(r.status)}</span></div>
          <div className="hist-mid"><span>{r.customer_name || '—'} <span className="hint">· {dmy(r.date)}</span></span><b>{money(r.total)}</b></div>
        </Link>
      ))}
      {!profile.business_name && (
        <p className="hint pad">Tip: add your business name &amp; phone in <Link to="/settings">Settings</Link> so it shows on invoices.</p>
      )}
    </div>
  )
}
