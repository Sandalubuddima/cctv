import { Routes, Route, Navigate, NavLink } from 'react-router-dom'
import { ToastProvider } from './components/Toast'
import { AppDataProvider } from './components/AppData'
import Dashboard from './pages/Dashboard'
import Bill from './pages/Bill'
import History from './pages/History'
import InvoiceView from './pages/InvoiceView'
import Settings from './pages/Settings'

export default function App() {
  return (
    <ToastProvider>
      <AppDataProvider>
        <div className="app">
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
      </AppDataProvider>
    </ToastProvider>
  )
}
