'use client'
import { useCallback, useEffect, useState } from 'react'
import { Check, EyeOff, Star, X } from 'lucide-react'
import { Badge, Button, Card, SectionHeader } from '@/components/ui'
import { Modal } from '@/components/ui/Modal'
import { useToast } from '@/components/ui/Toast'
import { Empty, ErrorBanner, Field, Loading, Tabs, TextInput, fmtDate } from '@/components/ui/Form'
import { api, type Review } from '@/lib/api'

type Status = 'pending' | 'approved' | 'rejected' | 'hidden'

function Stars({ n }: { n: number }) {
  return <span className="text-accent tracking-tight" aria-label={`${n} out of 5`}>{'★'.repeat(n)}<span className="text-white/20">{'★'.repeat(5 - n)}</span></span>
}

export default function ReviewsPage() {
  const toast = useToast()
  const [status, setStatus] = useState<Status>('pending')
  const [items, setItems] = useState<Review[]>([])
  const [counts, setCounts] = useState<Record<string, number>>({})
  const [loading, setLoading] = useState(true)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState<string | null>(null)
  const [rejectFor, setRejectFor] = useState<Review | null>(null)
  const [reason, setReason] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    setErr('')
    try {
      const r = await api.getReviews(status)
      setItems(r.items)
      setCounts(r.counts ?? {})
    } catch (e: any) {
      setErr(e?.message ?? 'Could not load reviews')
    } finally {
      setLoading(false)
    }
  }, [status])
  useEffect(() => { load() }, [load])

  const act = async (r: Review, action: 'approve' | 'reject' | 'hide' | 'feature' | 'unfeature', why?: string) => {
    setBusy(r.id + action)
    try {
      await api.moderateReview(r.id, action, why)
      toast.success({ approve: 'Approved — now live on the website and app', reject: 'Rejected', hide: 'Hidden', feature: 'Featured at the top', unfeature: 'No longer featured' }[action])
      load()
    } catch (e: any) {
      toast.error(e?.message ?? 'Action failed')
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="max-w-[1000px] space-y-6">
      <SectionHeader title="Reviews & testimonials" sub="Real reviews written in the app. Approved reviews with permission to publish appear on 3tabz.com and in the app. You can approve, hide or feature — never edit — a review." />
      <Tabs value={status} onChange={setStatus} tabs={(['pending', 'approved', 'rejected', 'hidden'] as Status[]).map(s => ({ value: s, label: s[0].toUpperCase() + s.slice(1), count: counts[s] ?? 0 }))} />
      {err && <ErrorBanner message={err} onRetry={load} />}
      {loading ? <Loading /> : items.length === 0 ? <Empty title={`No ${status} reviews`} sub={status === 'pending' ? 'New reviews from the app show up here for approval.' : undefined} /> : (
        <div className="space-y-3">
          {items.map(r => (
            <Card key={r.id}>
              <div className="flex items-start gap-4">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <Stars n={r.rating} />
                    {r.title && <span className="text-white font-medium">{r.title}</span>}
                    {r.featured && <Badge color="accent">Featured</Badge>}
                    {!r.consentToPublish && <Badge color="yellow">Private feedback — no permission to publish</Badge>}
                    {r.authorWasPro && <Badge>Pro</Badge>}
                  </div>
                  <p className="text-sm text-[#d4d4d4] mt-2 whitespace-pre-wrap leading-relaxed">{r.body}</p>
                  <p className="text-xs text-[#6b6b6b] mt-2">
                    Shown as <b className="text-[#a3a3a3]">{r.displayName}</b>{r.context ? ` · ${r.context}` : ''} · {r.email} · {r.platform ?? '—'} · {r.country ?? '—'} · {fmtDate(r.updatedAt)}
                    {r.moderatedBy ? ` · by ${r.moderatedBy}` : ''}{r.rejectReason ? ` · reason: ${r.rejectReason}` : ''}
                  </p>
                </div>
                <div className="flex flex-col gap-1.5 shrink-0">
                  {r.status !== 'approved' && <Button size="sm" onClick={() => act(r, 'approve')} disabled={!!busy}><Check size={12} /> Approve</Button>}
                  {r.status === 'approved' && r.consentToPublish && (r.featured
                    ? <Button size="sm" variant="secondary" onClick={() => act(r, 'unfeature')} disabled={!!busy}><Star size={12} /> Unfeature</Button>
                    : <Button size="sm" variant="secondary" onClick={() => act(r, 'feature')} disabled={!!busy}><Star size={12} /> Feature</Button>)}
                  {r.status !== 'rejected' && <Button size="sm" variant="danger" onClick={() => { setReason(''); setRejectFor(r) }} disabled={!!busy}><X size={12} /> Reject</Button>}
                  {r.status === 'approved' && <Button size="sm" variant="ghost" onClick={() => act(r, 'hide')} disabled={!!busy}><EyeOff size={12} /> Hide</Button>}
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}
      <Modal open={!!rejectFor} onClose={() => setRejectFor(null)} title="Reject review" size="sm"
        footer={<><Button size="sm" variant="secondary" onClick={() => setRejectFor(null)}>Cancel</Button><Button size="sm" variant="danger" onClick={() => { const r = rejectFor!; setRejectFor(null); act(r, 'reject', reason || undefined) }}>Reject</Button></>}>
        <Field label="Reason (optional, shown to the author)" hint="e.g. contains personal details, or medical advice to others.">
          <TextInput value={reason} onChange={setReason} maxLength={200} />
        </Field>
      </Modal>
    </div>
  )
}
