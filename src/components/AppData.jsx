import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import * as api from '../lib/api'

// Profile + product list, loaded once after login and shared by all pages.
const Ctx = createContext(null)
export const useAppData = () => useContext(Ctx)

export function AppDataProvider({ children }) {
  const [profile, setProfile] = useState(null)
  const [products, setProducts] = useState(null)
  const [error, setError] = useState('')

  const reloadProducts = useCallback(async () => {
    let list = await api.listProducts({ includeInactive: true })
    if (list.length === 0) {
      // First login: copy the default price list into this account (needs seed.sql)
      try {
        const n = await api.loadDefaultProducts()
        if (n > 0) list = await api.listProducts({ includeInactive: true })
      } catch { /* seed.sql not run yet; Settings page lets you add products */ }
    }
    setProducts(list)
    return list
  }, [])

  const reloadProfile = useCallback(async () => {
    const p = await api.getProfile()
    setProfile(p)
    return p
  }, [])

  useEffect(() => {
    Promise.all([reloadProfile(), reloadProducts()]).catch((e) => setError(e.message))
  }, [reloadProfile, reloadProducts])

  if (error) {
    return (
      <div className="center-msg">
        <div className="card" style={{ maxWidth: 460 }}>
          <h2>Cannot load data</h2>
          <p className="err">{error}</p>
          <p className="hint">Check that you ran the SQL files in Supabase (see README.md), then reload.</p>
          <button className="btn" onClick={() => location.reload()}>Reload</button>
        </div>
      </div>
    )
  }
  if (!profile || !products) return <div className="center-msg">Loading…</div>

  return (
    <Ctx.Provider value={{ profile, setProfile, products, setProducts, reloadProducts, reloadProfile }}>
      {children}
    </Ctx.Provider>
  )
}
