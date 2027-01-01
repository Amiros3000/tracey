'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'

const OPTIONS = [
  {
    label: 'Import statement',
    color: '#6366f1',
    href: '/accounts?import=1',
    icon: (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
        <path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4M7 10l5 5 5-5M12 15V3"
          stroke="white" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    ),
  },
  {
    label: 'Income',
    color: 'var(--success)',
    href: '/log?type=income',
    icon: (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
        <line x1="12" y1="20" x2="12" y2="4" stroke="white" strokeWidth="2.5" strokeLinecap="round" />
        <line x1="4" y1="12" x2="20" y2="12" stroke="white" strokeWidth="2.5" strokeLinecap="round" />
      </svg>
    ),
  },
  {
    label: 'Expense',
    color: 'var(--danger)',
    href: '/log?type=expense',
    icon: (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
        <line x1="12" y1="20" x2="12" y2="4" stroke="white" strokeWidth="2.5" strokeLinecap="round" />
        <line x1="4" y1="12" x2="20" y2="12" stroke="white" strokeWidth="2.5" strokeLinecap="round" />
      </svg>
    ),
  },
]

export default function FAB() {
  const [open, setOpen]       = useState(false)
  const [closing, setClosing] = useState(false)
  const router = useRouter()

  // After close animation completes, fully unmount items
  useEffect(() => {
    if (!closing) return
    const t = setTimeout(() => { setOpen(false); setClosing(false) }, 280)
    return () => clearTimeout(t)
  }, [closing])

  function handleOpen()  { setOpen(true) }
  function handleClose() { if (open && !closing) setClosing(true) }
  function toggle()      { open ? handleClose() : handleOpen() }

  function go(href: string) {
    handleClose()
    setTimeout(() => router.push(href), 140) // wait halfway through close
  }

  // Items rendered bottom-to-top (Expense closest to button)
  const reversedOptions = [...OPTIONS].reverse()

  return (
    <>
      <style>{`
        /* Open — pop in from button upward, staggered bottom-to-top */
        @keyframes fabIn {
          0%   { opacity: 0; transform: scale(0.55) translateY(14px); }
          65%  { transform: scale(1.06) translateY(-3px); }
          100% { opacity: 1; transform: scale(1) translateY(0); }
        }
        /* Close — shrink back toward button, staggered top-to-bottom */
        @keyframes fabOut {
          0%   { opacity: 1; transform: scale(1) translateY(0); }
          100% { opacity: 0; transform: scale(0.55) translateY(14px); }
        }
        .fab-in-0  { animation: fabIn  0.24s cubic-bezier(0.34,1.56,0.64,1) 0ms   both; }
        .fab-in-1  { animation: fabIn  0.24s cubic-bezier(0.34,1.56,0.64,1) 60ms  both; }
        .fab-in-2  { animation: fabIn  0.24s cubic-bezier(0.34,1.56,0.64,1) 120ms both; }
        .fab-out-0 { animation: fabOut 0.16s ease-in 0ms   both; }
        .fab-out-1 { animation: fabOut 0.16s ease-in 50ms  both; }
        .fab-out-2 { animation: fabOut 0.16s ease-in 100ms both; }
      `}</style>

      {(open || closing) && (
        <div onClick={handleClose} style={{ position: 'fixed', inset: 0, zIndex: 58, backgroundColor: 'rgba(0,0,0,0.35)', opacity: closing ? 0 : 1, transition: 'opacity 0.2s ease' }} />
      )}

      <div className="fab-wrap">

        {(open || closing) && reversedOptions.map((opt, i) => (
          <button
            key={opt.label}
            onClick={() => go(opt.href)}
            className={closing ? `fab-out-${i}` : `fab-in-${i}`}
            style={{
              display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16,
              width: 220, minHeight: 52, padding: '8px 8px 8px 18px',
              backgroundColor: 'var(--card)', border: '1px solid var(--border)', borderRadius: 14,
              cursor: 'pointer', fontFamily: 'Nunito, sans-serif',
            }}
          >
            <span style={{ fontWeight: 700, fontSize: 15, color: 'var(--text-primary)', whiteSpace: 'nowrap' }}>
              {opt.label}
            </span>
            <div style={{
              width: 36, height: 36, borderRadius: 10,
              backgroundColor: opt.color,
              display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
            }}>
              {opt.icon}
            </div>
          </button>
        ))}

        <button
          onClick={toggle}
          aria-label="Log transaction"
          style={{
            width: 52, height: 52, borderRadius: 14,
            backgroundColor: 'var(--text-primary)',
            border: 'none', cursor: 'pointer',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            transform: (open && !closing) ? 'rotate(45deg)' : 'rotate(0deg)',
            transition: 'transform 0.22s cubic-bezier(0.34,1.56,0.64,1)',
          }}
        >
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
            <line x1="12" y1="4" x2="12" y2="20" stroke="var(--card)" strokeWidth="2.5" strokeLinecap="round" />
            <line x1="4" y1="12" x2="20" y2="12" stroke="var(--card)" strokeWidth="2.5" strokeLinecap="round" />
          </svg>
        </button>
      </div>
    </>
  )
}
