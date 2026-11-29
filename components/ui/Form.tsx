'use client'
import { clsx } from 'clsx'
import { AlertCircle, Loader2 } from 'lucide-react'

export function Field({ label, hint, children, className }: { label: string; hint?: string; children: React.ReactNode; className?: string }) {
  return (
    <label className={clsx('flex flex-col gap-1.5', className)}>
      <span className="text-xs text-[#a3a3a3] uppercase tracking-wider font-semibold">{label}</span>
      {children}
      {hint && <span className="text-xs text-[#6b6b6b] leading-relaxed">{hint}</span>}
    </label>
  )
}

export function TextInput({ value, onChange, placeholder, type = 'text', className, min, max, maxLength }: {
  value: string | number; onChange: (v: string) => void; placeholder?: string; type?: string; className?: string
  min?: number; max?: number; maxLength?: number
}) {
  return (
    <input
      type={type} value={value} min={min} max={max} maxLength={maxLength} placeholder={placeholder}
      onChange={e => onChange(e.target.value)}
      className={clsx('w-full bg-[#0d0d0d] border border-white/12 text-white text-sm px-3 py-2 outline-none focus:border-white/35 placeholder:text-[#666]', className)}
    />
  )
}

export function Checkbox({ checked, onChange, label, hint }: { checked: boolean; onChange: (v: boolean) => void; label: string; hint?: string }) {
  return (
    <label className="flex items-start gap-2.5 cursor-pointer select-none">
      <input type="checkbox" checked={checked} onChange={e => onChange(e.target.checked)} className="mt-0.5 accent-[#C8F135] w-4 h-4" />
      <span className="text-sm text-[#d4d4d4] leading-snug">
        {label}
        {hint && <span className="block text-xs text-[#6b6b6b] mt-0.5">{hint}</span>}
      </span>
    </label>
  )
}

export function Tabs<T extends string>({ value, onChange, tabs }: { value: T; onChange: (v: T) => void; tabs: { value: T; label: string; count?: number }[] }) {
  return (
    <div className="flex gap-1 border-b border-white/8 mb-4" role="tablist">
      {tabs.map(t => (
        <button
          key={t.value} role="tab" aria-selected={value === t.value} onClick={() => onChange(t.value)}
          className={clsx('px-3 py-2 text-sm -mb-px border-b-2 transition-colors',
            value === t.value ? 'border-accent text-white font-medium' : 'border-transparent text-[#8a8a8a] hover:text-white')}
        >
          {t.label}{typeof t.count === 'number' && <span className="ml-1.5 text-xs text-[#6b6b6b]">{t.count}</span>}
        </button>
      ))}
    </div>
  )
}

export function Empty({ title, sub }: { title: string; sub?: string }) {
  return (
    <div className="py-14 text-center">
      <p className="text-sm text-white font-medium">{title}</p>
      {sub && <p className="text-xs text-[#6b6b6b] mt-1 max-w-sm mx-auto">{sub}</p>}
    </div>
  )
}

export function Loading({ label = 'Loading…' }: { label?: string }) {
  return <div className="flex items-center gap-2 text-sm text-[#8a8a8a] py-10 justify-center"><Loader2 size={14} className="animate-spin" />{label}</div>
}

export function ErrorBanner({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="flex items-center gap-3 border border-red-900 bg-red-950/30 text-red-300 text-sm px-4 py-3 mb-4">
      <AlertCircle size={14} />
      <span className="flex-1">{message}</span>
      {onRetry && <button onClick={onRetry} className="text-xs underline">Retry</button>}
    </div>
  )
}

export function fmtDate(d?: string | null, withTime = false) {
  if (!d) return '—'
  const dt = new Date(d)
  return withTime ? dt.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : dt.toLocaleDateString(undefined, { dateStyle: 'medium' })
}

export function downloadText(filename: string, text: string, type = 'text/csv') {
  const url = URL.createObjectURL(new Blob([text], { type }))
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
