'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useAuth } from '@/lib/auth'
import { api } from '@/lib/api'
import TraceyLogo from '@/components/TraceyLogo'
import {
  formatCAD, formatDate, getCycleEndDate, daysRemainingInCycle,
  currentCycleStart, today,
} from '@/lib/utils'

interface Expense        { id: number; amount: number; category: string; note: string | null; date: string }
interface NetWorth       { total_assets: number; total_liabilities: number; net_worth: number }
interface IncomeSettings { pay_cycle: string; cycle_start_date: string; savings_target: number }
interface RecurringItem  { id: number; type: string; amount: number; next_date: string }
interface Summary        { total: number; by_category: Record<string, number> }
interface GoalPlanItem   { id: number; name: string; set_aside: number }
interface GoalPlan       { total_set_aside: number; goals: GoalPlanItem[] }

/** 1840 -> "1,840.00" (no currency sign, for the slip's number column) */
function plain(amount: number): string {
  return amount.toLocaleString('en-CA', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

function whole(amount: number): string {
  return Math.round(amount).toLocaleString('en-CA')
}

export default function DashboardPage() {
  const { user } = useAuth()

  const [isDesktop, setIsDesktop]           = useState(false)
  const [loading, setLoading]               = useState(true)
  const [cycleSettings, setCycleSettings]   = useState<IncomeSettings | null>(null)
  const [incomeTotal, setIncomeTotal]       = useState(0)
  const [expenseTotal, setExpenseTotal]     = useState(0)
  const [recentExpenses, setRecentExpenses] = useState<Expense[]>([])
  const [hasAccounts, setHasAccounts]       = useState(false)
  const [billsTotal, setBillsTotal]         = useState(0)
  const [billsCount, setBillsCount]         = useState(0)
  const [goalPlan, setGoalPlan]             = useState<GoalPlan | null>(null)
  const [emailDismissed, setEmailDismissed] = useState(false)
  const [resendSent, setResendSent]         = useState(false)

  useEffect(() => {
    const check = () => setIsDesktop(window.innerWidth >= 768)
    check()
    window.addEventListener('resize', check)
    return () => window.removeEventListener('resize', check)
  }, [])

  useEffect(() => {
    setEmailDismissed(!!localStorage.getItem('tracey_email_dismissed'))
  }, [])

  useEffect(() => {
    async function load() {
      try {
        const settings = await api.get<IncomeSettings>('/income/settings')
        setCycleSettings(settings)
        const startDate = settings.cycle_start_date
          ? currentCycleStart(settings.cycle_start_date, settings.pay_cycle as any)
          : today()
        const endDate = getCycleEndDate(startDate, settings.pay_cycle as any)

        const [incomeRes, expenseRes, expensesRes, nwRes, billsRes, planRes] = await Promise.allSettled([
          api.get<Summary>(`/income/summary?start_date=${startDate}&end_date=${endDate}`),
          api.get<Summary>(`/expenses/summary?start_date=${startDate}&end_date=${endDate}`),
          api.get<Expense[]>('/expenses?limit=5'),
          api.get<NetWorth>('/accounts/net-worth'),
          api.get<RecurringItem[]>(`/recurring/upcoming?end_date=${endDate}`),
          api.get<GoalPlan>(`/goals/plan?cycle_start=${startDate}&cycle_end=${endDate}`),
        ])

        if (incomeRes.status   === 'fulfilled') setIncomeTotal(incomeRes.value.total)
        if (expenseRes.status  === 'fulfilled') setExpenseTotal(expenseRes.value.total)
        if (expensesRes.status === 'fulfilled') setRecentExpenses(expensesRes.value)
        if (nwRes.status === 'fulfilled') {
          setHasAccounts(nwRes.value.total_assets > 0 || nwRes.value.total_liabilities > 0)
        }
        if (billsRes.status === 'fulfilled') {
          const debits = billsRes.value.filter(r => r.type === 'debit')
          setBillsTotal(debits.reduce((sum, r) => sum + r.amount, 0))
          setBillsCount(debits.length)
        }
        if (planRes.status === 'fulfilled') setGoalPlan(planRes.value)
      } catch (err) {
        console.error('Dashboard load error:', err)
      } finally {
        setLoading(false)
      }
    }
    load()
  }, [])

  const hasCycle        = !!(cycleSettings?.cycle_start_date)
  const hasTransactions = recentExpenses.length > 0 || incomeTotal > 0
  const checklistDone   = hasCycle && hasAccounts && hasTransactions
  const payCycle        = (cycleSettings?.pay_cycle || 'biweekly') as any
  const cycleStart      = hasCycle ? currentCycleStart(cycleSettings!.cycle_start_date, payCycle) : today()
  const cycleEnd        = getCycleEndDate(cycleStart, payCycle)
  const daysLeft        = daysRemainingInCycle(cycleEnd)
  const hasIncome       = incomeTotal > 0

  // The sum on the slip. Goals hold back their per-cycle reserve; the manual
  // savings target from Settings is added on top as "other savings".
  const otherSavings = cycleSettings?.savings_target ?? 0
  const goalsAside   = goalPlan?.total_set_aside ?? 0
  const setAside     = goalsAside + otherSavings
  const left         = incomeTotal - expenseTotal - billsTotal - setAside
  const isShort      = hasIncome && left < 0
  const perDay       = hasIncome && left > 0 ? left / daysLeft : 0

  const asideParts = [
    ...(goalPlan?.goals ?? []).filter(g => g.set_aside > 0).map(g => `${g.name} ${whole(g.set_aside)}`),
    ...(otherSavings > 0 ? [`Other savings ${whole(otherSavings)}`] : []),
  ]
  const asideSub = asideParts.length === 0
    ? 'Give a goal a date to start'
    : asideParts.length <= 2
      ? asideParts.join(' · ')
      : `${asideParts.slice(0, 2).join(' · ')} · +${asideParts.length - 2} more`

  if (loading) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', padding: 80 }}>
        <div className="spinner" />
      </div>
    )
  }

  const accent = isShort ? 'var(--danger-text)' : 'var(--primary-text)'

  const lines = [
    { label: 'Paycheque',           sub: 'This pay period',                                    value: plain(incomeTotal),          href: '/log?type=income' },
    { label: 'Spent so far',        sub: `Since ${formatDate(cycleStart)}`,                    value: `− ${plain(expenseTotal)}`,  href: '/overview' },
    { label: 'Bills still due',     sub: billsCount > 0 ? `${billsCount} before payday` : 'None before payday', value: `− ${plain(billsTotal)}`, href: '/recurring' },
    { label: 'Set aside for goals', sub: asideSub,                                             value: `− ${plain(setAside)}`,      href: '/goals' },
  ]

  /* ── The pay slip: today's number on the tear-off, the sum below it ── */
  const PaySlip = (
    <section aria-label="Pay slip" className="slip">
      <div style={{ padding: '20px 20px 22px' }}>
        {hasIncome ? (
          <>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 12 }}>
              <p style={{ fontSize: 13, fontWeight: 700, color: accent }}>Yours to spend today</p>
              <p style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)', whiteSpace: 'nowrap' }}>{formatDate(today())}</p>
            </div>
            <p className="mono" style={{ margin: '10px 0 0', fontSize: 54, fontWeight: 700, lineHeight: 1, letterSpacing: '-0.04em', color: accent }}>
              {formatCAD(perDay)}
            </p>
            <p style={{ marginTop: 10, fontSize: 13, fontWeight: 600, color: 'var(--text-secondary)', lineHeight: 1.45 }}>
              {isShort
                ? `You are ${formatCAD(-left)} short this pay period. The lines below show where it went.`
                : left === 0
                  ? 'Everything from this paycheque is spoken for.'
                  : 'Bills and goals are already taken out.'}
            </p>
          </>
        ) : hasCycle ? (
          <>
            <p style={{ fontSize: 20, fontWeight: 800, color: 'var(--text-primary)', lineHeight: 1.2 }}>Log your paycheque</p>
            <p style={{ fontSize: 13, color: 'var(--text-secondary)', margin: '6px 0 14px', lineHeight: 1.5 }}>
              Tracey needs this pay period&apos;s paycheque to work out what is yours to spend each day.
            </p>
            <Link href="/log?type=income" className="slip-cta">Log paycheque</Link>
          </>
        ) : (
          <>
            <p style={{ fontSize: 20, fontWeight: 800, color: 'var(--text-primary)', lineHeight: 1.2 }}>Set up your pay cycle</p>
            <p style={{ fontSize: 13, color: 'var(--text-secondary)', margin: '6px 0 14px', lineHeight: 1.5 }}>
              Tell Tracey when you get paid and it will work out what is yours to spend each day.
            </p>
            <Link href="/settings" className="slip-cta">Go to settings</Link>
          </>
        )}
      </div>

      {hasIncome && (
        <>
          <div aria-hidden className="slip-tear" />

          <div style={{ padding: '14px 20px 18px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 6 }}>
              <p style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', color: 'var(--text-secondary)' }}>
                How we got there
              </p>
              <p style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)' }}>
                {formatDate(cycleStart)} – {formatDate(cycleEnd)}
              </p>
            </div>

            {lines.map((line, i) => (
              <Link key={line.label} href={line.href} className="slip-line"
                style={{ borderBottom: i === lines.length - 1 ? '2px solid var(--text-primary)' : '1px solid var(--border)' }}>
                <span style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
                  <span style={{ fontSize: 15, fontWeight: 700, color: 'var(--text-primary)' }}>{line.label}</span>
                  <span style={{ fontSize: 12, color: 'var(--text-secondary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{line.sub}</span>
                </span>
                <span className="mono" style={{ fontSize: 15, fontWeight: 500, color: 'var(--text-primary)', whiteSpace: 'nowrap', flexShrink: 0 }}>{line.value}</span>
              </Link>
            ))}

            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', minHeight: 40 }}>
              <span style={{ fontSize: 15, fontWeight: 800, color: 'var(--text-primary)' }}>{isShort ? 'Short by' : 'Left to spend'}</span>
              <span className="mono" style={{ fontSize: 15, fontWeight: 700, color: isShort ? 'var(--danger-text)' : 'var(--text-primary)' }}>{plain(Math.abs(left))}</span>
            </div>
            {!isShort && (
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
                <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-secondary)' }}>
                  ÷ {daysLeft} day{daysLeft !== 1 ? 's' : ''} until payday
                </span>
                <span className="mono" style={{ fontSize: 13, fontWeight: 700, color: 'var(--primary-text)', whiteSpace: 'nowrap' }}>= {plain(perDay)} a day</span>
              </div>
            )}
          </div>
        </>
      )}
    </section>
  )

  const Recent = (
    <section aria-label="Recent" style={{ padding: '0 4px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', minHeight: 44 }}>
        <h2 style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', color: 'var(--text-secondary)' }}>Recent</h2>
        <Link href="/overview" style={{ fontSize: 13, fontWeight: 700, color: 'var(--primary-text)', textDecoration: 'none' }}>See all</Link>
      </div>
      {recentExpenses.length === 0 ? (
        <div style={{ borderTop: '1px solid var(--border)', padding: '16px 0' }}>
          <p style={{ color: 'var(--text-secondary)', fontSize: 14, marginBottom: 10 }}>Nothing logged yet.</p>
          <Link href="/log" className="slip-cta">Log your first purchase</Link>
        </div>
      ) : recentExpenses.map(e => {
        const category = e.category.replace(/^\S+\s/, '')
        return (
          <div key={e.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, minHeight: 44, borderTop: '1px solid var(--border)' }}>
            <span style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              <span style={{ fontSize: 14, fontWeight: 700, color: 'var(--text-primary)' }}>{e.note || category}</span>
              <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)' }}>
                {e.note ? ` · ${category}` : ''} · {e.date === today() ? 'Today' : formatDate(e.date)}
              </span>
            </span>
            <span className="mono" style={{ fontSize: 14, fontWeight: 500, color: 'var(--text-primary)', flexShrink: 0 }}>− {plain(e.amount)}</span>
          </div>
        )
      })}
    </section>
  )

  return (
    <div className="page-content">

      {/* Header — mobile only (the sidebar carries the logo and Settings on desktop) */}
      {!isDesktop && (
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
          <TraceyLogo size="sm" />
          <Link href="/settings" aria-label="Settings and more"
            style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: 44, height: 44, marginRight: -10, color: 'var(--text-secondary)' }}>
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden>
              <line x1="4" y1="7" x2="20" y2="7" /><line x1="4" y1="12" x2="20" y2="12" /><line x1="4" y1="17" x2="20" y2="17" />
              <circle cx="9" cy="7" r="2.2" fill="var(--bg)" /><circle cx="15" cy="12" r="2.2" fill="var(--bg)" /><circle cx="8" cy="17" r="2.2" fill="var(--bg)" />
            </svg>
          </Link>
        </div>
      )}

      {/* Email banner — dismissible */}
      {user && user.email && !user.email_verified && !emailDismissed && (
        <div style={{
          backgroundColor: 'var(--surface)', border: '1px solid var(--border)',
          borderRadius: 12, padding: '12px 16px', marginBottom: 16,
          display: 'flex', alignItems: 'center', gap: 12,
        }}>
          <div style={{ flex: 1 }}>
            <p style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-primary)', lineHeight: 1.3 }}>
              Verify your email
            </p>
            <p style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>
              {resendSent
                ? 'Sent! Check your inbox and spam folder.'
                : `A verification link was sent to ${user.email}. Check your inbox or spam folder.`}
            </p>
          </div>
          {!resendSent && (
            <button
              onClick={async () => {
                try { await api.post('/auth/resend-verification', {}); setResendSent(true) } catch {}
              }}
              style={{ fontSize: 12, fontWeight: 700, color: 'var(--primary-text)', background: 'none', border: 'none', cursor: 'pointer', padding: 0, flexShrink: 0, textDecoration: 'underline' }}
            >
              Resend
            </button>
          )}
          <button
            aria-label="Dismiss"
            onClick={() => { localStorage.setItem('tracey_email_dismissed', '1'); setEmailDismissed(true) }}
            style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-secondary)', fontSize: 18, lineHeight: 1, padding: 0, flexShrink: 0 }}
          >
            ×
          </button>
        </div>
      )}

      {/* Getting started checklist */}
      {!checklistDone && (
        <div className="card" style={{ marginBottom: 16 }}>
          <p style={{ fontSize: 11, fontWeight: 800, color: 'var(--primary-text)', textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 12 }}>
            Getting started
          </p>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {[
              { done: hasCycle,        label: 'Set your pay cycle',          sub: 'Powers your daily number',    href: '/settings' },
              { done: hasAccounts,     label: 'Add an account',              sub: 'Track balances & net worth',  href: '/accounts' },
              { done: hasTransactions, label: 'Log or import a transaction', sub: 'Start tracking spending',     href: '/log' },
            ].map(item => (
              <Link key={item.label} href={item.done ? '#' : item.href}
                style={{ display: 'flex', alignItems: 'center', gap: 12, textDecoration: 'none', opacity: item.done ? 0.45 : 1 }}>
                <div style={{
                  width: 22, height: 22, borderRadius: '50%', flexShrink: 0,
                  backgroundColor: item.done ? 'var(--primary)' : 'transparent',
                  border: `2px solid ${item.done ? 'var(--primary)' : 'var(--border)'}`,
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                }}>
                  {item.done && (
                    <svg width="11" height="11" viewBox="0 0 12 12" fill="none">
                      <path d="M2 6l3 3 5-5" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  )}
                </div>
                <div style={{ flex: 1 }}>
                  <p style={{ fontSize: 14, fontWeight: 700, color: 'var(--text-primary)', lineHeight: 1.2 }}>{item.label}</p>
                  <p style={{ fontSize: 11, color: 'var(--text-secondary)' }}>{item.sub}</p>
                </div>
                {!item.done && (
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" style={{ flexShrink: 0 }}>
                    <path d="M9 18l6-6-6-6" stroke="var(--text-secondary)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                )}
              </Link>
            ))}
          </div>
        </div>
      )}

      {/* Slip beside the recent list on desktop, stacked on mobile */}
      {isDesktop ? (
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 320px', gap: 32, alignItems: 'start' }}>
          {PaySlip}
          {Recent}
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          {PaySlip}
          {Recent}
        </div>
      )}
    </div>
  )
}
