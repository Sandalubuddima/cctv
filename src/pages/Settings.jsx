import { useEffect, useMemo, useRef, useState } from 'react'
import { useAppData } from '../components/AppData'
import { useToast } from '../components/Toast'
import PinPad from '../components/PinPad'
import * as api from '../lib/api'
import * as backup from '../lib/backup'
import { setPin, removePin } from '../lib/pin'
import { requestPersist, storageInfo } from '../lib/storage'
import { money } from '../lib/format'

export default function Settings() {
  const { ownerVisible, unlock } = useAppData()

  useEffect(() => {
    if (ownerVisible && location.hash) document.querySelector(location.hash)?.scrollIntoView()
  }, [ownerVisible])

  if (!ownerVisible) {
    return (
      <div className="page">
        <div className="page-head"><h1>Settings</h1></div>
        <section className="card center">
          <p>🔒 Settings are locked (prices, cost and backup).</p>
          <button className="btn primary big full" onClick={unlock}>Enter PIN</button>
        </section>
      </div>
    )
  }

  return (
    <div className="page">
      <div className="page-head"><h1>Settings</h1></div>
      <BackupSection />
      <BusinessForm />
      <PriceEditor />
      <SecuritySection />
      <StorageSection />
    </div>
  )
}

function fmtDateTime(iso) {
  if (!iso) return 'never'
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Colombo', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit',
  }).format(new Date(iso))
}

const COUNT_LABELS = [['invoices', 'Bills'], ['invoice_items', 'Bill lines'], ['customers', 'Customers'], ['products', 'Products']]

function BackupSection() {
  const { reloadAll } = useAppData()
  const toast = useToast()
  const [last, setLast] = useState(null)
  const [pending, setPending] = useState(null) // { data, counts, current, fileName }
  const [busy, setBusy] = useState(false)
  const fileRef = useRef()
  const canShare = useMemo(() => backup.canShareFiles(), [])

  const refresh = () => backup.lastBackupAt().then(setLast)
  useEffect(() => { refresh() }, [])

  async function run(fn) {
    setBusy(true)
    try { await fn() } catch (e) { toast(e.message || String(e), 'err') } finally { setBusy(false) }
  }

  const download = () => run(async () => {
    const name = await backup.downloadBackup()
    toast(`Saved ${name} ✓`)
    refresh()
  })

  const share = () => run(async () => {
    const r = await backup.shareBackup()
    if (r === 'shared') { toast('Backup shared ✓'); refresh() }
  })

  async function pickFile(e) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    await run(async () => {
      const { data, counts } = await backup.readBackupFile(file)
      const current = await backup.currentCounts()
      setPending({ data, counts, current, fileName: file.name })
    })
  }

  const confirmRestore = () => run(async () => {
    await backup.restoreBackup(pending.data)
    setPending(null)
    await reloadAll()
    toast('Backup restored ✓')
  })

  return (
    <section className="card" id="backup">
      <h2>Backup</h2>
      <p className="hint">All data is only on this phone. Download or share a backup every week (to WhatsApp, Google Drive or email).</p>
      <p>Last backup: <b data-testid="last-backup">{fmtDateTime(last)}</b></p>
      <div className="grid2">
        <button className="btn primary" disabled={busy} onClick={download}>⬇️ Download backup</button>
        {canShare
          ? <button className="btn ok" disabled={busy} onClick={share}>📤 Share backup</button>
          : <button className="btn" disabled title="This browser cannot share files">📤 Share (not supported)</button>}
      </div>
      <button className="btn full" disabled={busy} onClick={() => fileRef.current.click()}>♻️ Restore backup…</button>
      <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={pickFile} data-testid="restore-input" />

      {pending && (
        <div className="modal" role="dialog" aria-modal="true" aria-label="Restore backup">
          <div className="card confirm">
            <h2>Restore this backup?</h2>
            <p className="hint">{pending.fileName}<br />Made on {fmtDateTime(pending.data.exportedAt)}</p>
            <table className="cmp">
              <thead><tr><th></th><th>Now on phone</th><th>In backup</th></tr></thead>
              <tbody>
                {COUNT_LABELS.map(([k, l]) => (
                  <tr key={k}><td>{l}</td><td>{pending.current[k]}</td><td><b>{pending.counts[k]}</b></td></tr>
                ))}
              </tbody>
            </table>
            <p className="err"><b>Everything now on this phone will be replaced</b> by the backup. This cannot be undone.</p>
            <div className="grid2">
              <button className="btn big" disabled={busy} onClick={() => setPending(null)}>Cancel</button>
              <button className="btn danger armed big" disabled={busy} onClick={confirmRestore}>Yes, replace</button>
            </div>
          </div>
        </div>
      )}
    </section>
  )
}

function SecuritySection() {
  const { pinOn, setPinOn, setUnlocked, lock } = useAppData()
  const toast = useToast()
  const [step, setStep] = useState(null) // null | 'new' | 'confirm'
  const [first, setFirst] = useState('')
  const [armed, setArmed] = useState(false)

  async function onEnter(pin) {
    if (step === 'new') { setFirst(pin); setStep('confirm'); return }
    if (pin !== first) { setStep('new'); setFirst(''); toast('PINs did not match. Try again.', 'err'); return }
    try {
      await setPin(pin)
      setPinOn(true)
      setUnlocked(true)
      toast('PIN set ✓')
    } catch (e) { toast(e.message, 'err') }
    setStep(null)
  }

  async function off() {
    if (!armed) { setArmed(true); setTimeout(() => setArmed(false), 3000); return }
    await removePin()
    setPinOn(false)
    setArmed(false)
    toast('PIN removed')
  }

  return (
    <section className="card" id="pin">
      <h2>PIN lock</h2>
      <p className="hint">With a PIN, cost, profit, Settings and backups are hidden until you type the PIN. Making bills still works. It locks again when you leave the app or after 5 minutes.</p>
      {pinOn ? (
        <>
          <p>PIN lock is <b className="ok-text">ON</b></p>
          <div className="grid2">
            <button className="btn" onClick={() => setStep('new')}>Change PIN</button>
            <button className="btn primary" onClick={lock}>🔒 Lock now</button>
          </div>
          <button className={'btn full danger' + (armed ? ' armed' : '')} onClick={off}>{armed ? 'Sure? Tap again' : 'Turn off PIN'}</button>
        </>
      ) : (
        <>
          <p>PIN lock is <b>OFF</b></p>
          <button className="btn primary full" onClick={() => setStep('new')}>Set a 4-digit PIN</button>
        </>
      )}
      {step && (
        <PinPad
          key={step}
          mode="enter"
          title={step === 'new' ? 'New PIN' : 'Type the PIN again'}
          subtitle={step === 'new' ? 'Choose 4 numbers' : 'To make sure'}
          onEnter={onEnter}
          onDone={() => { setStep(null); setFirst('') }}
        />
      )}
    </section>
  )
}

function StorageSection() {
  const [info, setInfo] = useState(null)
  const refresh = () => storageInfo().then(setInfo)
  useEffect(() => { refresh() }, [])
  if (!info) return null
  return (
    <section className="card">
      <h2>Phone storage</h2>
      <p>
        Keep data safe: <b>{info.persisted ? 'Yes ✓' : info.persisted === false ? 'Not yet' : 'Unknown'}</b>
        {info.usage != null && <span className="hint"> · using {(info.usage / 1024 / 1024).toFixed(1)} MB</span>}
      </p>
      {!info.persisted && (
        <>
          <p className="hint">The browser may clear data if the phone is very full. Adding the app to the home screen usually makes it safe. Backups are still the best protection.</p>
          <button className="btn full" onClick={async () => { await requestPersist(); refresh() }}>Ask browser to keep data</button>
        </>
      )}
    </section>
  )
}

function BusinessForm() {
  const { profile, setProfile } = useAppData()
  const toast = useToast()
  const [f, setF] = useState(profile)
  const [busy, setBusy] = useState(false)
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })

  async function save(e) {
    e.preventDefault()
    setBusy(true)
    try {
      setProfile(await api.saveProfile(f))
      toast('Business details saved ✓')
    } catch (err) { toast(err.message, 'err') } finally { setBusy(false) }
  }

  return (
    <form className="card" onSubmit={save}>
      <h2>My business (invoice header)</h2>
      <label>Business name<input value={f.business_name} onChange={set('business_name')} placeholder="Ex: Kasun CCTV Solutions" /></label>
      <div className="grid2">
        <label>Phone<input type="tel" value={f.phone} onChange={set('phone')} /></label>
        <label>Address<input value={f.address} onChange={set('address')} /></label>
      </div>
      <label>Invoice footer note<textarea rows={2} value={f.invoice_footer_note} onChange={set('invoice_footer_note')} /></label>
      <div className="grid2">
        <label>Invoice number start<input value={f.invoice_prefix} onChange={set('invoice_prefix')} placeholder="INV" /></label>
        <label>Quotation number start<input value={f.quotation_prefix} onChange={set('quotation_prefix')} placeholder="Q" /></label>
      </div>
      <p className="hint">Numbers look like {f.invoice_prefix || 'INV'}-2612-0001 (year 26, month 12, bill 1). New numbering starts every month.</p>
      <button className="btn primary full" disabled={busy}>{busy ? 'Saving…' : 'Save business details'}</button>
    </form>
  )
}

function PriceEditor() {
  const { products, setProducts, reloadProducts } = useAppData()
  const toast = useToast()
  const [q, setQ] = useState('')
  const [showOff, setShowOff] = useState(true)

  const categories = useMemo(() => [...new Set(products.map((p) => p.category))], [products])
  const groups = useMemo(() => {
    const t = q.toLowerCase().trim()
    const m = new Map()
    for (const p of products) {
      if (!showOff && !p.active) continue
      if (t && !`${p.name} ${p.model} ${p.category}`.toLowerCase().includes(t)) continue
      if (!m.has(p.category)) m.set(p.category, [])
      m.get(p.category).push(p)
    }
    return [...m.entries()]
  }, [products, q, showOff])

  const replace = (row) => setProducts((list) => list.map((p) => (p.id === row.id ? row : p)))

  async function loadDefaults() {
    try {
      const n = await api.loadDefaultProducts()
      await reloadProducts()
      toast(n ? `Loaded ${n} products ✓` : 'You already have products')
    } catch (e) { toast(e.message, 'err') }
  }

  return (
    <>
      <BulkIncrease onDone={reloadProducts} count={products.length} />
      <AddProduct categories={categories} onAdded={(row) => setProducts((l) => [...l, row])} nextSort={Math.max(0, ...products.map((p) => p.sort_order)) + 10} />

      <section className="card">
        <h2>Product prices ({products.length})</h2>
        {products.length === 0 && (
          <button className="btn primary full" onClick={loadDefaults}>Load default product list</button>
        )}
        <input type="search" placeholder="Search products…" value={q} onChange={(e) => setQ(e.target.value)} />
        <label className="check"><input type="checkbox" checked={showOff} onChange={(e) => setShowOff(e.target.checked)} /> Show disabled products</label>
        <datalist id="cat-list">{categories.map((c) => <option key={c} value={c} />)}</datalist>
        {groups.map(([cat, list]) => (
          <div key={cat}>
            <div className="cat">{cat}</div>
            {list.map((p) => <ProductRow key={`${p.id}:${p.cost_price}:${p.sell_price}:${p.active}`} p={p} onSaved={replace} />)}
          </div>
        ))}
      </section>
    </>
  )
}

function ProductRow({ p, onSaved }) {
  const toast = useToast()
  const [f, setF] = useState({ ...p, cost_price: String(Number(p.cost_price)), sell_price: String(Number(p.sell_price)) })
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const dirty = ['category', 'name', 'model'].some((k) => f[k] !== p[k]) ||
    Number(f.cost_price) !== Number(p.cost_price) || Number(f.sell_price) !== Number(p.sell_price)
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })

  async function save(patch = {}) {
    if (!f.name.trim()) { toast('Name cannot be empty', 'err'); return }
    setBusy(true)
    try {
      const row = await api.updateProduct(p.id, { ...f, ...patch, name: f.name.trim() })
      onSaved(row)
      setF({ ...row, cost_price: String(Number(row.cost_price)), sell_price: String(Number(row.sell_price)) })
      toast('Saved ✓')
    } catch (e) { toast(e.message, 'err') } finally { setBusy(false) }
  }

  const margin = Number(f.sell_price) - Number(f.cost_price)

  return (
    <div className={'prow' + (p.active ? '' : ' off')}>
      <div className="prow-top">
        <button type="button" className="prow-name" onClick={() => setOpen(!open)}>
          <b>{p.name}</b> {p.model && <small>{p.model}</small>} {!p.active && <span className="badge">disabled</span>}
        </button>
      </div>
      <div className="prow-prices">
        <label>Cost<input type="number" inputMode="decimal" step="any" min="0" value={f.cost_price} onChange={set('cost_price')} /></label>
        <label>Sell<input type="number" inputMode="decimal" step="any" min="0" value={f.sell_price} onChange={set('sell_price')} /></label>
        <div className={'margin' + (margin < 0 ? ' neg' : '')}>{money(margin)}</div>
      </div>
      {open && (
        <div className="prow-more">
          <label>Name<input value={f.name} onChange={set('name')} /></label>
          <div className="grid2">
            <label>Model<input value={f.model} onChange={set('model')} /></label>
            <label>Category<input list="cat-list" value={f.category} onChange={set('category')} /></label>
          </div>
          <button type="button" className="btn small" disabled={busy} onClick={() => save({ active: !p.active })}>
            {p.active ? 'Disable (hide from picker)' : 'Enable again'}
          </button>
        </div>
      )}
      {dirty && (
        <div className="prow-save">
          <button type="button" className="btn primary small" disabled={busy} onClick={() => save()}>Save</button>
          <button type="button" className="btn small" onClick={() => setF({ ...p, cost_price: String(Number(p.cost_price)), sell_price: String(Number(p.sell_price)) })}>Cancel</button>
        </div>
      )}
    </div>
  )
}

function AddProduct({ categories, onAdded, nextSort }) {
  const toast = useToast()
  const blank = { category: categories[0] || 'Other', name: '', model: '', cost_price: '', sell_price: '' }
  const [f, setF] = useState(blank)
  const [open, setOpen] = useState(false)
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })

  async function add(e) {
    e.preventDefault()
    if (!f.name.trim()) return
    try {
      const row = await api.addProduct({ ...f, name: f.name.trim(), category: f.category.trim() || 'Other', sort_order: nextSort })
      onAdded(row)
      setF({ ...blank, category: f.category })
      toast('Product added ✓')
    } catch (err) { toast(err.message, 'err') }
  }

  if (!open) return <button className="btn full add-prod" onClick={() => setOpen(true)}>+ Add new product</button>

  return (
    <form className="card" onSubmit={add}>
      <h2>Add new product</h2>
      <label>Category<input list="cat-list" value={f.category} onChange={set('category')} /></label>
      <label>Name<input value={f.name} onChange={set('name')} placeholder="Ex: Cruiser 2 5MP" /></label>
      <label>Model<input value={f.model} onChange={set('model')} /></label>
      <div className="grid2">
        <label>Cost (Rs)<input type="number" inputMode="decimal" step="any" min="0" value={f.cost_price} onChange={set('cost_price')} /></label>
        <label>Sell (Rs)<input type="number" inputMode="decimal" step="any" min="0" value={f.sell_price} onChange={set('sell_price')} /></label>
      </div>
      <div className="grid2">
        <button type="button" className="btn" onClick={() => setOpen(false)}>Close</button>
        <button className="btn primary" disabled={!f.name.trim()}>Add product</button>
      </div>
    </form>
  )
}

function BulkIncrease({ onDone, count }) {
  const toast = useToast()
  const [pct, setPct] = useState('')
  const [round, setRound] = useState('0')
  const [armed, setArmed] = useState(false)
  const [busy, setBusy] = useState(false)

  async function go() {
    const n = Number(pct)
    if (!n) { toast('Enter a % first', 'err'); return }
    if (!armed) { setArmed(true); setTimeout(() => setArmed(false), 4000); return }
    setArmed(false)
    setBusy(true)
    try {
      const c = await api.bulkIncrease(n, Number(round))
      await onDone()
      toast(`${c} sell prices changed by ${n}% ✓`)
      setPct('')
    } catch (e) { toast(e.message, 'err') } finally { setBusy(false) }
  }

  return (
    <section className="card">
      <h2>Increase all sell prices</h2>
      <div className="grid2">
        <label>Percent (%)<input type="number" inputMode="decimal" step="any" value={pct} onChange={(e) => setPct(e.target.value)} placeholder="Ex: 5" /></label>
        <label>Rounding
          <select value={round} onChange={(e) => setRound(e.target.value)}>
            <option value="0">No rounding</option>
            <option value="10">Nearest Rs 10</option>
            <option value="100">Nearest Rs 100</option>
          </select>
        </label>
      </div>
      <button className={'btn full' + (armed ? ' danger armed' : ' primary')} disabled={busy || !count} onClick={go}>
        {armed ? `Sure? Change ${count} products — tap again` : 'Apply to all products'}
      </button>
      <p className="hint">Only sell prices change. Cost prices and old bills stay the same. Use a minus number (ex: -5) to reduce.</p>
    </section>
  )
}
