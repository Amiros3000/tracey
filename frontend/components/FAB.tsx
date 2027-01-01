'use client'

import Link from 'next/link'

/**
 * The log button. One tap opens the log screen on Expense; Income is the
 * toggle at the top of that screen, and statement import lives on Accounts.
 */
export default function FAB() {
  return (
    <div className="fab-wrap">
      <Link href="/log?type=expense" aria-label="Log a purchase or income" style={{
        width: 52, height: 52, borderRadius: 14,
        backgroundColor: 'var(--text-primary)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
      }}>
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden>
          <line x1="12" y1="4" x2="12" y2="20" stroke="var(--card)" strokeWidth="2.5" strokeLinecap="round" />
          <line x1="4" y1="12" x2="20" y2="12" stroke="var(--card)" strokeWidth="2.5" strokeLinecap="round" />
        </svg>
      </Link>
    </div>
  )
}
