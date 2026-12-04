import { useMemo, useState } from 'react'
import { money } from '../lib/format'

// Products grouped by category, with search. "+" adds to the bill.
export default function ProductPicker({ products, countFor, onAdd, onAddCustom, onClose, open, itemCount, showCost = true }) {
  const [q, setQ] = useState('')

  const groups = useMemo(() => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean)
    const map = new Map()
    for (const p of products) {
      if (!p.active) continue
      const hay = `${p.name} ${p.model} ${p.category}`.toLowerCase()
      if (words.length && !words.every((w) => hay.includes(w))) continue
      if (!map.has(p.category)) map.set(p.category, [])
      map.get(p.category).push(p)
    }
    return [...map.entries()]
  }, [products, q])

  return (
    <section className={'picker card' + (open ? ' open' : '')} aria-label="Products">
      <div className="picker-head">
        <h2>Add items</h2>
        <button type="button" className="btn primary picker-done" onClick={onClose}>
          Done{itemCount ? ` (${itemCount})` : ''}
        </button>
      </div>
      <input
        type="search"
        className="search"
        placeholder="Search… (5MP, bulb, 4G, cruiser)"
        value={q}
        onChange={(e) => setQ(e.target.value)}
      />
      <div className="picker-list">
        {groups.length === 0 && <p className="hint pad">Nothing found.</p>}
        {groups.map(([cat, list]) => (
          <div key={cat}>
            <div className="cat">{cat}</div>
            {list.map((p) => {
              const n = countFor(p.id)
              return (
                <div className="prod" key={p.id}>
                  <div className="prod-name">
                    <b>{p.name}</b>
                    {p.model && <small>{p.model}</small>}
                  </div>
                  <div className="prod-price">
                    <div className="sell">{money(p.sell_price)}</div>
                    {showCost && <div className="cost">cost {money(p.cost_price)}</div>}
                  </div>
                  <button
                    type="button"
                    className={'add-btn' + (n ? ' has' : '')}
                    onClick={() => onAdd(p)}
                    aria-label={`Add ${p.name}`}
                  >
                    {n ? `+ ${n}` : '+'}
                  </button>
                </div>
              )
            })}
          </div>
        ))}
      </div>
      <CustomItemForm onAdd={onAddCustom} />
    </section>
  )
}

function CustomItemForm({ onAdd }) {
  const [name, setName] = useState('')
  const [cost, setCost] = useState('')
  const [sell, setSell] = useState('')
  const [qty, setQty] = useState('1')

  function submit(e) {
    e.preventDefault()
    if (!name.trim()) return
    onAdd({ name: name.trim(), cost: Number(cost) || 0, sell: Number(sell) || 0, qty: Number(qty) || 1 })
    setName(''); setCost(''); setSell(''); setQty('1')
  }

  return (
    <form className="custom" onSubmit={submit}>
      <div className="cat">Other item (installation, cable, labour…)</div>
      <input placeholder="Item name (ex: Installation, Cable per meter)" value={name} onChange={(e) => setName(e.target.value)} />
      <div className="grid3">
        <label>Qty<input type="number" inputMode="decimal" step="any" min="0" value={qty} onChange={(e) => setQty(e.target.value)} /></label>
        <label>Cost (Rs)<input type="number" inputMode="decimal" step="any" min="0" placeholder="0" value={cost} onChange={(e) => setCost(e.target.value)} /></label>
        <label>Sell (Rs)<input type="number" inputMode="decimal" step="any" min="0" placeholder="0" value={sell} onChange={(e) => setSell(e.target.value)} /></label>
      </div>
      <button className="btn full" disabled={!name.trim()}>+ Add this item</button>
      <p className="hint">Cost = your price (customer never sees). Sell = price for customer.</p>
    </form>
  )
}
