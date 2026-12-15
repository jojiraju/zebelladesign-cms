import { Component, Suspense, lazy, useEffect, useState, type ErrorInfo, type ReactNode } from "react"
import { BrowserRouter, Navigate, NavLink, Outlet, Route, Routes, useLocation } from 'react-router-dom'
import { LogOut, Menu, MoreHorizontal, X } from 'lucide-react'
import { GROUPS, NAV, TAB_BAR, isTopLevel, sectionFor } from './lib/nav'
import { AuthProvider, useAuth } from './lib/auth'
import type { Permission } from './lib/permissions'
import { ConfirmProvider, Spinner, ToastProvider, useConfirm } from './components/ui'
import { Logo } from './components/Logo'
import { Tip } from './components/Tip'
import { LoginPage, NoAccessPage } from './pages/Login'

interface EBProps { children: ReactNode }
interface EBState { hasError: boolean; error: Error | null }

class ErrorBoundary extends Component<EBProps, EBState> {
  state: EBState = { hasError: false, error: null }
  static getDerivedStateFromError(error: Error): EBState {
    return { hasError: true, error }
  }
  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Caught by ErrorBoundary:', error, errorInfo)
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen flex-col items-center justify-center p-6 text-center bg-espresso text-ivory">
          <div className="max-w-md rounded-2xl bg-espresso/90 p-8 border border-white/10 shadow-2xl">
            <h2 className="text-2xl font-bold text-danger">Something went wrong</h2>
            <p className="mt-3 text-sm text-ivory/70">{this.state.error?.message || 'An unexpected error occurred.'}</p>
            <button
              onClick={() => { this.setState({ hasError: false, error: null }); window.location.href = '/' }}
              className="btn btn-solid mt-6"
            >
              Refresh Overview
            </button>
          </div>
        </div>
      )
    }
    return this.props.children
  }
}
const L = <T extends Record<string, unknown>>(f: () => Promise<T>, k: keyof T) => lazy(() => f().then((m) => ({ default: m[k] as React.ComponentType })))
const Dashboard = L(() => import("./pages/Dashboard"), "default")
const ProductsPage = L(() => import("./pages/Products"), "ProductsPage")
const ProductEditorPage = L(() => import("./pages/Products"), "ProductEditorPage")
const OrdersPage = L(() => import("./pages/Orders"), "OrdersPage")
const OrderDetailPage = L(() => import("./pages/Orders"), "OrderDetailPage")
const CustomersPage = L(() => import("./pages/Customers"), "default")
const InventoryPage = L(() => import("./pages/Inventory"), "default")
const Analytics = L(() => import("./pages/Analytics"), "default")
const ContentPage = L(() => import("./pages/Content"), "default")
const SettingsPage = L(() => import("./pages/Settings"), "default")
const CategoriesPage = L(() => import("./pages/resources"), "CategoriesPage")
const CollectionsPage = L(() => import("./pages/resources"), "CollectionsPage")
const CouponsPage = L(() => import("./pages/resources"), "CouponsPage")
const OffersPage = L(() => import("./pages/resources"), "OffersPage")
const OfferEditPage = L(() => import("./pages/resources"), "OfferEditPage")
const BannersPage = lazy(() => import("./pages/Banners"))
const AdvertisementsPage = L(() => import("./pages/resources"), "AdvertisementsPage")
const AdvertisementEditPage = L(() => import("./pages/resources"), "AdvertisementEditPage")
const TestimonialsPage = L(() => import("./pages/resources"), "TestimonialsPage")
const CategoryEditPage = L(() => import("./pages/resources"), "CategoryEditPage")
const CollectionEditPage = L(() => import("./pages/resources"), "CollectionEditPage")
const CouponEditPage = L(() => import("./pages/resources"), "CouponEditPage")
const TestimonialEditPage = L(() => import("./pages/resources"), "TestimonialEditPage")
const InventoryAdjustPage = L(() => import("./pages/Inventory"), "InventoryAdjustPage")
const InventoryHistoryPage = L(() => import("./pages/Inventory"), "InventoryHistoryPage")
const CustomerDetailPage = L(() => import("./pages/Customers"), "CustomerDetailPage")
const NewsletterPage = L(() => import("./pages/Misc"), "NewsletterPage")
const MessagesPage = lazy(() => import("./pages/Messages"))
const MessageDetailPage = L(() => import("./pages/Messages"), "MessageDetailPage")
const AuditLogsPage = L(() => import("./pages/Misc"), "AuditLogsPage")

function Shell() {
  const loc = useLocation()
  const { user, role, can, logout } = useAuth()
  const confirm = useConfirm()
  const [open, setOpen] = useState(false)
  const signOut = async () => {
    const ok = await confirm({
      title: 'Sign out', icon: LogOut, tone: 'brand',
      message: <>Are you sure you want to sign out of the admin panel{user?.email ? <> as <b className="text-espresso">{user.email}</b></> : ''}? Any unsaved changes on this page will be lost.</>,
      confirmLabel: 'Yes, sign out', cancelLabel: 'No, stay',
    })
    if (ok) void logout()
  }
  const items = NAV.filter((n) => !n.perm || can(n.perm))
  const initial = (user?.email ?? '?')[0].toUpperCase()
  const top = isTopLevel(loc.pathname)
  const tabs = TAB_BAR.map((p) => items.find((i) => i.to === p)).filter((x): x is (typeof items)[number] => !!x)
  const { item: current } = sectionFor(loc.pathname)
  const moreActive = !!current && !TAB_BAR.includes(current.to)

  // Lock page scroll while the drawer is open; links close it on click.
  useEffect(() => {
    if (!open) return
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    window.addEventListener('keydown', esc)
    return () => { document.body.style.overflow = prev; window.removeEventListener('keydown', esc) }
  }, [open])

  const nav = (
    <nav aria-label="Main" className="flex-1 space-y-5 overflow-y-auto px-3 py-4">
      {GROUPS.map((g) => {
        const links = g.paths.map((p) => items.find((i) => i.to === p)).filter((x): x is (typeof items)[number] => !!x)
        if (!links.length) return null
        return (
          <div key={g.title}>
            <p className="mb-1.5 px-3 text-[0.64rem] font-semibold uppercase tracking-[0.24em] text-[#c8a46a]/60">{g.title}</p>
            <div className="space-y-0.5">
              {links.map(({ to, label, icon: Icon }) => (
                <NavLink key={to} to={to} end={to === '/'} onClick={() => setOpen(false)}
                  className="nav-link flex items-center gap-3 rounded-full px-2 py-1.5 text-[0.84rem] font-medium text-ivory/75 hover:bg-ivory/5 hover:text-white">
                  <span className="nav-ico"><Icon size={16} strokeWidth={1.9} /></span>{label}
                </NavLink>
              ))}
            </div>
          </div>
        )
      })}
    </nav>
  )
  const profile = (
    <div className="border-t border-ivory/10 p-3">
      <div className="flex items-center gap-3 rounded-lg p-2">
        <div className="avatar h-9 w-9 text-sm">{initial}</div>
        <div className="min-w-0 flex-1"><p className="truncate text-[0.8rem] font-medium text-white">{user?.email}</p><p className="text-xs capitalize text-ivory/50">{role}</p></div>
        <Tip title="Sign out"><button onClick={() => void signOut()} aria-label="Sign out" className="grid h-9 w-9 place-items-center rounded-lg text-ivory/60 hover:bg-ivory/10 hover:text-white"><LogOut size={16} /></button></Tip>
      </div>
    </div>
  )
  return (
    <div className="min-h-screen lg:pl-[17.75rem]">
      <aside className="side fixed bottom-3 left-3 top-3 z-20 hidden w-[16.5rem] flex-col rounded-3xl shadow-2xl shadow-black/20 lg:flex">
        <div className="flex flex-col items-center px-6 pb-3 pt-7"><Logo light to="/" /><hr className="hairline mt-5 w-16" /></div>
        {nav}
        {profile}
      </aside>

      {/* phone / tablet header */}
      <header className="mobile-bar sticky top-0 z-30 flex h-14 items-center justify-between px-3 lg:hidden">
        <Tip title="Menu" placement="bottom"><button aria-label="Open menu" onClick={() => setOpen(true)} className="grid h-10 w-10 place-items-center rounded-full text-ivory/90 hover:bg-white/10"><Menu size={20} /></button></Tip>
        <Logo light size="sm" to="/" />
        <div className="avatar h-8 w-8 text-xs" aria-hidden>{initial}</div>
      </header>

      {open && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Menu">
          <div className="drawer-scrim absolute inset-0 bg-espresso/60 backdrop-blur-[2px]" onClick={() => setOpen(false)} />
          <div className="side drawer absolute inset-y-0 left-0 flex w-[min(19rem,86vw)] flex-col shadow-2xl">
            <div className="flex items-center justify-between px-5 pb-2 pt-5">
              <Logo light size="sm" />
              <Tip title="Close menu" placement="bottom"><button aria-label="Close menu" onClick={() => setOpen(false)} className="grid h-10 w-10 place-items-center rounded-full text-ivory hover:bg-white/10"><X size={20} /></button></Tip>
            </div>
            <hr className="hairline mx-5 w-16" />
            {nav}
            {profile}
          </div>
        </div>
      )}

      <main className={`flex min-h-screen min-w-0 flex-col p-4 pb-28 sm:p-6 sm:pb-28 lg:pb-6 lg:pl-3 2xl:p-8 2xl:pl-3`}>
        <div className="mx-auto flex w-full max-w-[1920px] flex-1 flex-col"><Suspense fallback={<Spinner />}><div key={loc.pathname} className="page flex flex-1 flex-col"><Outlet /></div></Suspense></div>
      </main>

      {/* phone tab bar on list pages; editors show their own action bar here instead */}
      {top && (
        <nav aria-label="Quick" className="tabbar fixed inset-x-0 bottom-0 z-30 grid lg:hidden" style={{ gridTemplateColumns: `repeat(${tabs.length + 1}, minmax(0, 1fr))` }}>
          {tabs.map(({ to, label, icon: Icon }) => (
            <NavLink key={to} to={to} end={to === '/'} className="tab-link">
              <Icon size={20} strokeWidth={1.7} /><span>{label}</span>
            </NavLink>
          ))}
          <button type="button" onClick={() => setOpen(true)} className="tab-link" aria-current={moreActive ? 'page' : undefined}>
            <MoreHorizontal size={20} strokeWidth={1.7} /><span>More</span>
          </button>
        </nav>
      )}
    </div>
  )
}

function Gate() {
  const { user, role, ready } = useAuth()
  if (!ready) return <Spinner />
  if (!user) return <LoginPage />
  if (!role) return <NoAccessPage />
  return <Shell />
}

/** Route-level permission check (UI only — the API enforces access). */
function Need({ perm, children }: { perm: Permission; children: React.ReactNode }) {
  const { can } = useAuth()
  return can(perm) ? <>{children}</> : <p className="card text-sm">Your role does not include access to this section.</p>
}

export default function App() {
  return (
    <ErrorBoundary>
      <ToastProvider>
       <ConfirmProvider>
        <AuthProvider>
          <BrowserRouter>
            <Routes>
              <Route element={<Gate />}>
                <Route index element={<Dashboard />} />
                <Route path="orders" element={<Need perm="orders:read"><OrdersPage /></Need>} />
                <Route path="orders/:id" element={<Need perm="orders:read"><OrderDetailPage /></Need>} />
                <Route path="products" element={<Need perm="catalog:write"><ProductsPage /></Need>} />
                <Route path="products/new" element={<Need perm="catalog:write"><ProductEditorPage /></Need>} />
                <Route path="products/:id" element={<Need perm="catalog:write"><ProductEditorPage /></Need>} />
                <Route path="categories" element={<Need perm="catalog:write"><CategoriesPage /></Need>} />
                <Route path="categories/new" element={<Need perm="catalog:write"><CategoryEditPage /></Need>} />
                <Route path="categories/:id" element={<Need perm="catalog:write"><CategoryEditPage /></Need>} />
                <Route path="collections" element={<Need perm="catalog:write"><CollectionsPage /></Need>} />
                <Route path="collections/new" element={<Need perm="catalog:write"><CollectionEditPage /></Need>} />
                <Route path="collections/:id" element={<Need perm="catalog:write"><CollectionEditPage /></Need>} />
                <Route path="inventory" element={<Need perm="inventory:write"><InventoryPage /></Need>} />
                <Route path="inventory/:pid/adjust" element={<Need perm="inventory:write"><InventoryAdjustPage /></Need>} />
                <Route path="inventory/:pid/history" element={<Need perm="inventory:write"><InventoryHistoryPage /></Need>} />
                <Route path="offers" element={<Need perm="coupons:write"><OffersPage /></Need>} />
                <Route path="offers/new" element={<Need perm="coupons:write"><OfferEditPage /></Need>} />
                <Route path="offers/:id" element={<Need perm="coupons:write"><OfferEditPage /></Need>} />
                <Route path="coupons" element={<Need perm="coupons:write"><CouponsPage /></Need>} />
                <Route path="coupons/new" element={<Need perm="coupons:write"><CouponEditPage /></Need>} />
                <Route path="coupons/:id" element={<Need perm="coupons:write"><CouponEditPage /></Need>} />
                <Route path="customers" element={<Need perm="customers:read"><CustomersPage /></Need>} />
                <Route path="customers/:uid" element={<Need perm="customers:read"><CustomerDetailPage /></Need>} />
                <Route path="content" element={<Need perm="content:write"><ContentPage /></Need>} />
                <Route path="advertisements" element={<Need perm="content:write"><AdvertisementsPage /></Need>} />
                <Route path="advertisements/new" element={<Need perm="content:write"><AdvertisementEditPage /></Need>} />
                <Route path="advertisements/:id" element={<Need perm="content:write"><AdvertisementEditPage /></Need>} />
                <Route path="banners" element={<Need perm="content:write"><BannersPage /></Need>} />
                <Route path="banners/*" element={<Navigate to="/banners" replace />} />
                <Route path="testimonials" element={<Need perm="content:write"><TestimonialsPage /></Need>} />
                <Route path="testimonials/new" element={<Need perm="content:write"><TestimonialEditPage /></Need>} />
                <Route path="testimonials/:id" element={<Need perm="content:write"><TestimonialEditPage /></Need>} />
                <Route path="newsletter" element={<Need perm="roles:manage"><NewsletterPage /></Need>} />
          <Route path="messages" element={<Need perm="content:write"><MessagesPage /></Need>} />
          <Route path="messages/:id" element={<Need perm="content:write"><MessageDetailPage /></Need>} />
                <Route path="analytics" element={<Need perm="analytics:read"><Analytics /></Need>} />
                <Route path="settings" element={<Need perm="content:write"><SettingsPage /></Need>} />
                <Route path="audit-logs" element={<Need perm="audit:read"><AuditLogsPage /></Need>} />
                <Route path="*" element={<Navigate to="/" replace />} />
              </Route>
            </Routes>
          </BrowserRouter>
        </AuthProvider>
       </ConfirmProvider>
      </ToastProvider>
    </ErrorBoundary>
  )
}
