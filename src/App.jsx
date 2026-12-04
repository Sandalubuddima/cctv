import { useEffect, useState } from 'react'
import { Routes, Route, Navigate, NavLink, useLocation } from 'react-router-dom'
import { supabase, isConfigured } from './lib/supabase'
import { ToastProvider } from './components/Toast'
import { AppDataProvider } from './components/AppData'
import Login from './pages/Login'
import Dashboard from './pages/Dashboard'
import Bill from './pages/Bill'
import History from './pages/History'
import InvoiceView from './pages/InvoiceView'
import Settings from './pages/Settings'

export default function App() {
  const [session, setSession] = useState(undefined) // undefined = still checking

  useEffect(() => {
    if (!isConfigured) return
    supabase.auth.getSession().then(({ data }) => setSession(data.session))
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => setSession(s))
    return () => sub.subscription.unsubscribe()
  }, [])

  if (!isConfigured) return <SetupMissing />
  if (session === undefined) return <div className="center-msg">Loading…</div>
  if (!session) return <ToastProvider><Login /></ToastProvider>

  return (
    <ToastProvider>
      <AppDataProvider key={session.user.id}>
        <Shell />
      </AppDataProvider>
    </ToastProvider>
  )
}

function Shell() {
  const loc = useLocation()
  const isPrintView = loc.pathname.startsWith('/view/')
  return (
    <div className={'app' + (isPrintView ? ' app-print' : '')}>
      <main className="main">
        <Routes>
          <Route path="/" element={<Dashboard />} />
          <Route path="/new" element={<Bill />} />
          <Route path="/edit/:id" element={<Bill />} />
          <Route path="/view/:id" element={<InvoiceView />} />
          <Route path="/history" element={<History />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
      <nav className="bottom-nav no-print">
        <NavLink to="/" end><span className="ico">🏠</span>Home</NavLink>
        <NavLink to="/new"><span className="ico">➕</span>New bill</NavLink>
        <NavLink to="/history"><span className="ico">📄</span>History</NavLink>
        <NavLink to="/settings"><span className="ico">⚙️</span>Settings</NavLink>
      </nav>
    </div>
  )
}

function SetupMissing() {
  return (
    <div className="center-msg">
      <div className="card" style={{ maxWidth: 460 }}>
        <h2>Setup not finished</h2>
        <p>The app cannot find the Supabase keys.</p>
        <p className="hint">
          Add <b>VITE_SUPABASE_URL</b> and <b>VITE_SUPABASE_ANON_KEY</b> to Netlify environment
          variables (or to a <code>.env</code> file on your computer) and deploy again. See README.md.
        </p>
      </div>
    </div>
  )
}
