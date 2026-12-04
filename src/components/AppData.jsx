import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import * as api from '../lib/api'
import { getPinRecord } from '../lib/pin'
import { requestPersist } from '../lib/storage'
import PinPad from './PinPad'

// Profile, products and the owner lock, shared by all pages.
const Ctx = createContext(null)
export const useAppData = () => useContext(Ctx)

const IDLE_LOCK_MS = 5 * 60 * 1000

export function AppDataProvider({ children }) {
  const [profile, setProfile] = useState(null)
  const [products, setProducts] = useState(null)
  const [error, setError] = useState('')
  const [pinOn, setPinOn] = useState(false)
  const [unlocked, setUnlocked] = useState(false)
  const [asking, setAsking] = useState(null) // { resolve } while the PIN pad is open
  const idle = useRef()

  const reloadProducts = useCallback(async () => {
    let list = await api.listProducts({ includeInactive: true })
    if (list.length === 0 && (await api.loadDefaultProducts()) > 0) {
      list = await api.listProducts({ includeInactive: true })
    }
    setProducts(list)
    return list
  }, [])

  const reloadProfile = useCallback(async () => {
    const p = await api.getProfile()
    setProfile(p)
    return p
  }, [])

  const reloadAll = useCallback(async () => {
    await Promise.all([reloadProfile(), reloadProducts()])
    setPinOn(!!(await getPinRecord()))
  }, [reloadProfile, reloadProducts])

  useEffect(() => {
    reloadAll().catch((e) => setError(e.message || String(e)))
    requestPersist()
  }, [reloadAll])

  // Lock again when the app goes to background, or after 5 minutes without touches
  const lock = useCallback(() => setUnlocked(false), [])
  useEffect(() => {
    if (!pinOn || !unlocked) return
    const reset = () => { clearTimeout(idle.current); idle.current = setTimeout(lock, IDLE_LOCK_MS) }
    const onHide = () => { if (document.visibilityState === 'hidden') lock() }
    reset()
    const evs = ['pointerdown', 'keydown']
    evs.forEach((e) => window.addEventListener(e, reset))
    document.addEventListener('visibilitychange', onHide)
    return () => {
      clearTimeout(idle.current)
      evs.forEach((e) => window.removeEventListener(e, reset))
      document.removeEventListener('visibilitychange', onHide)
    }
  }, [pinOn, unlocked, lock])

  // Ask for the PIN. Resolves true if unlocked (or no PIN set).
  const unlock = useCallback(() => {
    if (!pinOn || unlocked) return Promise.resolve(true)
    return new Promise((resolve) => setAsking({ resolve }))
  }, [pinOn, unlocked])

  if (error) {
    return (
      <div className="center-msg">
        <div className="card" style={{ maxWidth: 460 }}>
          <h2>Cannot open the data</h2>
          <p className="err">{error}</p>
          <p className="hint">This browser may be blocking storage (private / incognito mode). Open the app in a normal window.</p>
          <button className="btn" onClick={() => location.reload()}>Reload</button>
        </div>
      </div>
    )
  }
  if (!profile || !products) return <div className="center-msg">Loading…</div>

  const ownerVisible = !pinOn || unlocked
  const value = {
    profile, setProfile, products, setProducts, reloadProducts, reloadProfile, reloadAll,
    pinOn, setPinOn, ownerVisible, unlock, lock, setUnlocked,
  }

  return (
    <Ctx.Provider value={value}>
      {children}
      {asking && (
        <PinPad
          title="Enter PIN"
          onDone={(ok) => { setAsking(null); if (ok) setUnlocked(true); asking.resolve(ok) }}
        />
      )}
    </Ctx.Provider>
  )
}
