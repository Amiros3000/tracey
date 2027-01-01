'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'

const NAV_ITEMS = [
  {
    href: '/dashboard',
    label: 'Home',
    icon: (active: boolean) => (
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
        <path d="M3 12L12 3L21 12V21H15V15H9V21H3V12Z"
          stroke={active ? 'var(--primary)' : 'var(--text-secondary)'}
          strokeWidth="2" strokeLinejoin="round" strokeLinecap="round"
          fill={active ? 'var(--primary-light-bg)' : 'none'} />
      </svg>
    ),
  },
  {
    href: '/overview',
    label: 'Spending',
    icon: (active: boolean) => (
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
        <rect x="3" y="3" width="18" height="18" rx="3"
          stroke={active ? 'var(--primary)' : 'var(--text-secondary)'}
          strokeWidth="2" fill={active ? 'var(--primary-light-bg)' : 'none'} />
        <path d="M8 17V13M12 17V9M16 17V12"
          stroke={active ? 'var(--primary)' : 'var(--text-secondary)'}
          strokeWidth="2" strokeLinecap="round" />
      </svg>
    ),
  },
  {
    href: '/recurring',
    label: 'Bills',
    icon: (active: boolean) => (
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
        <rect x="3" y="4" width="18" height="17" rx="2.5"
          stroke={active ? 'var(--primary)' : 'var(--text-secondary)'}
          strokeWidth="2" fill={active ? 'var(--primary-light-bg)' : 'none'} />
        <path d="M16 2v4M8 2v4M3 10h18"
          stroke={active ? 'var(--primary)' : 'var(--text-secondary)'}
          strokeWidth="2" strokeLinecap="round" />
      </svg>
    ),
  },
  {
    href: '/goals',
    label: 'Goals',
    icon: (active: boolean) => (
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
        <circle cx="12" cy="12" r="9"
          stroke={active ? 'var(--primary)' : 'var(--text-secondary)'}
          strokeWidth="2" fill={active ? 'var(--primary-light-bg)' : 'none'} />
        <circle cx="12" cy="12" r="4.5"
          stroke={active ? 'var(--primary)' : 'var(--text-secondary)'}
          strokeWidth="2" />
        <circle cx="12" cy="12" r="1.5"
          fill={active ? 'var(--primary)' : 'var(--text-secondary)'} />
      </svg>
    ),
  },
]

export default function BottomNav() {
  const pathname = usePathname()

  const renderItem = (item: typeof NAV_ITEMS[number]) => {
    const active = pathname === item.href || pathname.startsWith(item.href + '/')
    return (
      <Link key={item.href} href={item.href} aria-current={active ? 'page' : undefined}
        className="flex flex-col items-center justify-center py-2" style={{ flex: 1, minWidth: 44, minHeight: 64 }}>
        {item.icon(active)}
        <span style={{ fontSize: 11, marginTop: 2, fontWeight: active ? 800 : 700, color: active ? 'var(--primary-text)' : 'var(--text-secondary)' }}>
          {item.label}
        </span>
      </Link>
    )
  }

  return (
    <nav aria-label="Main" className="fixed bottom-0 left-0 right-0 z-50" style={{
      backgroundColor: 'var(--card)',
      borderTop: '1px solid var(--border)',
      paddingBottom: 'env(safe-area-inset-bottom)',
    }}>
      <div className="flex items-center justify-around max-w-lg mx-auto px-1">
        {NAV_ITEMS.slice(0, 2).map(renderItem)}
        {/* The log button (FAB) sits here */}
        <div aria-hidden style={{ width: 64, flexShrink: 0 }} />
        {NAV_ITEMS.slice(2).map(renderItem)}
      </div>
    </nav>
  )
}
