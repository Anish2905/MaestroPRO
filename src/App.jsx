import { useState, useEffect, useCallback, lazy, Suspense } from 'react'
import { api } from './api'
import { ToastProvider, useToast, useMobile } from './hooks/useApi.jsx'
import ErrorBoundary from './components/ErrorBoundary.jsx'

const PinLock = lazy(() => import('./screens/PinLock'))
const Dashboard = lazy(() => import('./screens/Dashboard'))
const PartyLedger = lazy(() => import('./screens/PartyLedger'))
const Billing = lazy(() => import('./screens/Billing'))
const Expenses = lazy(() => import('./screens/Expenses'))
const BalanceTracker = lazy(() => import('./screens/BalanceTracker'))
const InvoiceRegister = lazy(() => import('./screens/InvoiceRegister'))
const Reports = lazy(() => import('./screens/Reports'))
const StockMaster = lazy(() => import('./screens/StockMaster'))
const ExportXLS = lazy(() => import('./screens/ExportXLS'))
const AuditLog = lazy(() => import('./screens/AuditLog'))
const Settings = lazy(() => import('./screens/Settings'))

const NAV_ITEMS = {
  main: [
    { key: 'dashboard', label: 'Dashboard', icon: '◈' },
    { key: 'ledger', label: 'Ledger', icon: '☰' },
    { key: 'billing', label: 'Billing', icon: '◬' },
    { key: 'tracker', label: 'Tracker', icon: '⊡' },
  ],
  more: [
    { key: 'expenses', label: 'Expenses & Receipts', icon: '↕' },
    { key: 'invoices', label: 'Invoice Register', icon: '▤' },
    { key: 'reports', label: 'Reports', icon: '◎' },
    { key: 'stock', label: 'Stock Master', icon: '⊞' },
    { key: 'export', label: 'Export to XLS', icon: '↓' },
    { key: 'audit', label: 'Audit Log', icon: '⏱' },
    { key: 'settings', label: 'Settings', icon: '⚙' },
  ]
}

const SCREENS = {
  dashboard: { title: 'Dashboard', Component: Dashboard },
  ledger: { title: 'Party Ledger', Component: PartyLedger },
  billing: { title: 'New Invoice', Component: Billing },
  expenses: { title: 'Expenses & Receipts', Component: Expenses },
  tracker: { title: 'Balance Tracker', Component: BalanceTracker },
  invoices: { title: 'Invoice Register', Component: InvoiceRegister },
  reports: { title: 'Reports', Component: Reports },
  stock: { title: 'Stock Master', Component: StockMaster },
  export: { title: 'Export to XLS', Component: ExportXLS },
  audit: { title: 'Audit Log', Component: AuditLog },
  settings: { title: 'Settings', Component: Settings },
}

function AppInner() {
  const [isLocked, setIsLocked] = useState(true)
  const [activeScreen, setActiveScreen] = useState('dashboard')
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [moreOpen, setMoreOpen] = useState(false)
  const [refreshKey, setRefreshKey] = useState(0)
  const toast = useToast()
  const isMobile = useMobile()

  const triggerRefresh = useCallback(() => setRefreshKey(k => k + 1), [])

  const navigate = useCallback((screen) => {
    setActiveScreen(screen)
    setSidebarOpen(false)
    setMoreOpen(false)
  }, [])

  // Keyboard shortcuts
  useEffect(() => {
    function handleKey(e) {
      if (isLocked) return
      if (e.ctrlKey && e.key === 'n') { e.preventDefault(); navigate('billing'); }
      if (e.ctrlKey && e.key === 'e') { e.preventDefault(); navigate('export'); }
      if (e.ctrlKey && e.key === 'f') { e.preventDefault(); document.querySelector('.search-bar input')?.focus(); }
      if (e.key === 'Escape') { setMoreOpen(false); setSidebarOpen(false); }
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [isLocked, navigate])

  if (isLocked) {
    return (
      <Suspense fallback={<div className="empty-state loading">Loading...</div>}>
        <PinLock onUnlock={() => setIsLocked(false)} />
      </Suspense>
    )
  }

  const screen = SCREENS[activeScreen] || SCREENS.dashboard
  const { Component } = screen

  return (
    <div className="app-layout">
      {/* Desktop Sidebar */}
      <aside className={`sidebar ${sidebarOpen ? 'mobile-open' : ''}`}>
        <div className="sidebar-brand">
          <div className="sidebar-brand-name">◈ Maestro Pro</div>
          <div className="sidebar-brand-sub">Engineering Works — Bookkeeping</div>
        </div>
        <nav className="sidebar-nav">
          <div className="sidebar-group-label">Main</div>
          {NAV_ITEMS.main.map(item => (
            <div
              key={item.key}
              className={`sidebar-item ${activeScreen === item.key ? 'active' : ''}`}
              onClick={() => navigate(item.key)}
            >
              <span className="sidebar-item-icon">{item.icon}</span>
              {item.label}
            </div>
          ))}
          <div className="sidebar-group-label">More</div>
          {NAV_ITEMS.more.map(item => (
            <div
              key={item.key}
              className={`sidebar-item ${activeScreen === item.key ? 'active' : ''}`}
              onClick={() => navigate(item.key)}
            >
              <span className="sidebar-item-icon">{item.icon}</span>
              {item.label}
            </div>
          ))}
        </nav>
      </aside>

      {sidebarOpen && <div className="sidebar-overlay" onClick={() => setSidebarOpen(false)} />}

      {/* Main Content */}
      <div className="main-area">
        {/* Top Bar */}
        <header className="top-bar">
          {isMobile && (
            <button className="top-bar-btn" onClick={() => setSidebarOpen(true)}>☰</button>
          )}
          <h1 className="top-bar-title">{screen.title}</h1>
          {(activeScreen === 'billing' || activeScreen === 'ledger') ? null : (
            <button className="top-bar-btn accent" onClick={() => navigate('billing')}>+</button>
          )}
        </header>

        {/* Screen Content */}
        <div className="content-area">
          <Suspense fallback={<div className="empty-state loading">Loading...</div>}>
            <Component
              key={`${activeScreen}-${refreshKey}`}
              navigate={navigate}
              triggerRefresh={triggerRefresh}
              toast={toast}
            />
          </Suspense>
        </div>
      </div>

      {/* Mobile Bottom Tab Bar */}
      {isMobile && (
        <nav className="bottom-bar">
          {NAV_ITEMS.main.map(item => (
            <button
              key={item.key}
              className={`bottom-tab ${activeScreen === item.key ? 'active' : ''}`}
              onClick={() => navigate(item.key)}
            >
              <span className="bottom-tab-icon">{item.icon}</span>
              <span className="bottom-tab-label">{item.label}</span>
            </button>
          ))}
          <button
            className={`bottom-tab ${NAV_ITEMS.more.some(i => i.key === activeScreen) ? 'active' : ''}`}
            onClick={() => setMoreOpen(!moreOpen)}
          >
            <span className="bottom-tab-icon">⋯</span>
            <span className="bottom-tab-label">More</span>
          </button>
        </nav>
      )}

      {/* More Menu (Bottom Sheet) */}
      {moreOpen && (
        <>
          <div className="bottom-sheet-overlay" onClick={() => setMoreOpen(false)} />
          <div className="bottom-sheet">
            <div className="bottom-sheet-handle" />
            <div className="bottom-sheet-title">More</div>
            <div className="bottom-sheet-body">
              {NAV_ITEMS.more.map(item => (
                <div
                  key={item.key}
                  className={`list-item ${activeScreen === item.key ? 'active' : ''}`}
                  onClick={() => navigate(item.key)}
                >
                  <span style={{ fontSize: 18, width: 24, textAlign: 'center' }}>{item.icon}</span>
                  <div className="list-item-main">
                    <div className="list-item-title">{item.label}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  )
}

export default function App() {
  return (
    <ErrorBoundary>
      <ToastProvider>
        <AppInner />
      </ToastProvider>
    </ErrorBoundary>
  )
}
