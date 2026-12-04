import { useEffect, useMemo, useState } from 'react'
import { listCustomers } from '../lib/api'

// Type a name/phone: pick an existing customer from suggestions, or just keep typing for a new one.
export default function CustomerPicker({ value, onChange }) {
  const [all, setAll] = useState([])
  const [focus, setFocus] = useState(false)

  useEffect(() => {
    listCustomers().then(setAll).catch(() => {})
  }, [])

  const term = (value.name || '').toLowerCase().trim()
  const digits = (value.name || '').replace(/\D/g, '')
  const matches = useMemo(() => {
    if (!term || value.id) return []
    return all.filter((c) =>
      c.name.toLowerCase().includes(term) ||
      (digits.length >= 3 && c.phone.replace(/\D/g, '').includes(digits))
    ).slice(0, 6)
  }, [all, term, digits, value.id])

  const set = (k) => (e) => onChange({ ...value, [k]: e.target.value })

  return (
    <div className="cust">
      <label>Customer name
        {value.id && (
          <span className="pill ok">Saved customer
            <button type="button" className="link" onClick={() => onChange({ name: '', phone: '', address: '' })}>Change</button>
          </span>
        )}
      </label>
      <div className="suggest-wrap">
        <input
          value={value.name}
          onChange={set('name')}
          onFocus={() => setFocus(true)}
          onBlur={() => setTimeout(() => setFocus(false), 200)}
          placeholder="Type name or phone to search"
          autoComplete="off"
        />
        {focus && matches.length > 0 && (
          <ul className="suggest">
            {matches.map((c) => (
              <li key={c.id}>
                <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => { onChange({ ...c }); setFocus(false) }}>
                  <b>{c.name}</b> <span className="hint">{c.phone}</span>
                  {c.address && <div className="hint">{c.address}</div>}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      <div className="grid2">
        <label>Phone<input type="tel" inputMode="tel" value={value.phone} onChange={set('phone')} placeholder="07X XXX XXXX" /></label>
        <label>Address<input value={value.address} onChange={set('address')} /></label>
      </div>
    </div>
  )
}
