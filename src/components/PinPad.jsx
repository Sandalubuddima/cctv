import { useEffect, useState } from 'react'
import { checkPin } from '../lib/pin'

// Full-screen number pad. mode "check" verifies the saved PIN; mode "enter" just returns the 4 digits.
export default function PinPad({ title, subtitle, mode = 'check', onDone, onEnter }) {
  const [pin, setPin] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (pin.length !== 4) return
    let alive = true
    ;(async () => {
      if (mode === 'enter') { onEnter(pin); return }
      setBusy(true)
      const ok = await checkPin(pin)
      if (!alive) return
      setBusy(false)
      if (ok) onDone(true)
      else { setErr('Wrong PIN. Try again.'); setPin('') }
    })()
    return () => { alive = false }
  }, [pin]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const onKey = (e) => {
      if (/^\d$/.test(e.key)) press(e.key)
      else if (e.key === 'Backspace') setPin((p) => p.slice(0, -1))
      else if (e.key === 'Escape') onDone(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  function press(d) {
    if (busy) return
    setErr('')
    setPin((p) => (p.length < 4 ? p + d : p))
  }

  return (
    <div className="modal no-print" role="dialog" aria-modal="true" aria-label={title}>
      <div className="pinpad">
        <h2>🔒 {title}</h2>
        {subtitle && <p className="hint">{subtitle}</p>}
        <div className="pin-dots" aria-label={`${pin.length} of 4 digits`}>
          {[0, 1, 2, 3].map((i) => <span key={i} className={i < pin.length ? 'on' : ''} />)}
        </div>
        <p className="err pin-err">{busy ? 'Checking…' : err}</p>
        <div className="pin-keys">
          {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
            <button key={d} type="button" onClick={() => press(d)}>{d}</button>
          ))}
          <button type="button" className="pin-cancel" onClick={() => onDone(false)}>Cancel</button>
          <button type="button" onClick={() => press('0')}>0</button>
          <button type="button" aria-label="Delete" onClick={() => setPin((p) => p.slice(0, -1))}>⌫</button>
        </div>
      </div>
    </div>
  )
}
