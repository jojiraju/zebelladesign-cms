import { BadgePercent, BarChart3, Boxes, ClipboardList, FileText, FolderTree, Gift, Image, Inbox, LayoutGrid, Mail, Megaphone, MessageSquareQuote, Package, ScrollText, Settings, Shirt, Users, type LucideIcon } from 'lucide-react'
import type { Permission } from './permissions'

export interface NavItem { to: string; label: string; icon: LucideIcon; perm?: Permission }

export const NAV: NavItem[] = [
  { to: '/', label: 'Overview', icon: LayoutGrid },
  { to: '/orders', label: 'Orders', icon: ClipboardList, perm: 'orders:read' },
  { to: '/products', label: 'Products', icon: Shirt, perm: 'catalog:write' },
  { to: '/categories', label: 'Categories', icon: FolderTree, perm: 'catalog:write' },
  { to: '/collections', label: 'Collections', icon: Package, perm: 'catalog:write' },
  { to: '/inventory', label: 'Inventory', icon: Boxes, perm: 'inventory:write' },
  { to: '/offers', label: 'Offers', icon: BadgePercent, perm: 'coupons:write' },
  { to: '/coupons', label: 'Coupons', icon: Gift, perm: 'coupons:write' },
  { to: '/customers', label: 'Customers', icon: Users, perm: 'customers:read' },
  { to: '/messages', label: 'Messages', icon: Inbox, perm: 'content:write' },
  { to: '/content', label: 'Homepage', icon: FileText, perm: 'content:write' },
  { to: '/advertisements', label: 'Advertisements', icon: Megaphone, perm: 'content:write' },
  { to: '/banners', label: 'Banners', icon: Image, perm: 'content:write' },
  { to: '/testimonials', label: 'Testimonials', icon: MessageSquareQuote, perm: 'content:write' },
  { to: '/newsletter', label: 'Newsletter', icon: Mail, perm: 'roles:manage' },
  { to: '/analytics', label: 'Analytics', icon: BarChart3, perm: 'analytics:read' },
  { to: '/settings', label: 'Settings', icon: Settings, perm: 'content:write' },
  { to: '/audit-logs', label: 'Audit log', icon: ScrollText, perm: 'audit:read' },
]

export const GROUPS: { title: string; paths: string[] }[] = [
  { title: 'Overview', paths: ['/'] },
  { title: 'Sales', paths: ['/orders', '/customers', '/messages', '/offers', '/coupons'] },
  { title: 'Catalogue', paths: ['/products', '/categories', '/collections', '/inventory'] },
  { title: 'Storefront', paths: ['/content', '/advertisements', '/banners', '/testimonials', '/newsletter', '/settings'] },
  { title: 'Insights', paths: ['/analytics', '/audit-logs'] },
]

/** Shortcuts in the phone tab bar (the rest live behind "More"). */
export const TAB_BAR = ['/', '/orders', '/products', '/customers']

/** "Catalogue · Products" style label for the page at `pathname`. */
export function sectionFor(pathname: string): { group?: string; item?: NavItem } {
  const top = '/' + (pathname.split('/')[1] ?? '')
  const item = NAV.find((n) => n.to === top)
  const group = GROUPS.find((g) => g.paths.includes(top))?.title
  return { group, item }
}

/** Top-level list pages show the tab bar on phones; editors and detail pages get a bottom action bar instead. */
export const isTopLevel = (pathname: string) => pathname.split('/').filter(Boolean).length <= 1
