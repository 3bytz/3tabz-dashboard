'use client'
import { useCallback, useEffect, useState } from 'react'
import { Copy, Download, Plus, Ticket, Power, Eye, Search } from 'lucide-react'
import { Badge, Button, Card, SectionHeader, StatCard, Table, Td, Tr } from '@/components/ui'
import { ConfirmModal, Modal } from '@/components/ui/Modal'
import { useToast } from '@/components/ui/Toast'
import { Checkbox, Empty, ErrorBanner, Field, Loading, TextInput, downloadText, fmtDate } from '@/components/ui/Form'
import { api, type Voucher, type VoucherCreate, type VoucherStats } from '@/lib/api'

const WEB = 'https://3tabz.com'

const stateColor = (s: Voucher['state']) => (s === 'live' ? 'green' : s === 'used_up' ? 'yellow' : s === 'expired' ? 'gray' : 'red') as any

function emptyForm() {
  return {
    mode: 'single' as 'single' | 'batch',
    kind: 'pro_days' as Voucher['kind'],
    code: '', prefix: 'HOPE', count: '50', proDays: '30', percentOff: '50', maxRedemptions: '',
    newUsersOnly: true, expiresAt: '', campaign: '', note: '',
  }
}

export default function VouchersPage() {
  const toast = useToast()
  const [items, setItems] = useState<Voucher[]>([])
  const [total, setTotal] = useState(0)
  const [stats, setStats] = useState<VoucherStats | null>(null)
  const [loading, setLoading] = useState(true)
  const [err, setErr] = useState('')
  const [search, setSearch] = useState('')
  const [state, setState] = useState('')
  const [page, setPage] = useState(1)

  const [createOpen, setCreateOpen] = useState(false)
  const [form, setForm] = useState(emptyForm())
  const [saving, setSaving] = useState(false)
  const [created, setCreated] = useState<{ batchId: string | null; vouchers: Voucher[]; created: number } | null>(null)
  const [detail, setDetail] = useState<{ v: Voucher; rows: { at: string; channel: string; email: string }[] } | null>(null)
  const [toggle, setToggle] = useState<Voucher | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setErr('')
    try {
      const [list, s] = await Promise.all([api.getVouchers({ search, state, page }), api.getVoucherStats()])
      setItems(list.items)
      setTotal(list.total)
      setStats(s)
    } catch (e: any) {
      setErr(e?.message ?? 'Could not load vouchers')
    } finally {
      setLoading(false)
    }
  }, [search, state, page])

  useEffect(() => { load() }, [load])

  const set = (k: keyof ReturnType<typeof emptyForm>, v: any) => setForm(f => ({ ...f, [k]: v }))

  const submit = async () => {
    const body: VoucherCreate = {
      kind: form.kind,
      ...(form.kind === 'pro_days' ? { proDays: Number(form.proDays) } : { percentOff: Number(form.percentOff) }),
      newUsersOnly: form.newUsersOnly,
      expiresAt: form.expiresAt ? new Date(`${form.expiresAt}T23:59:59`).toISOString() : null,
      campaign: form.campaign.trim() || null,
      note: form.note.trim() || null,
    }
    if (form.mode === 'batch') {
      body.count = Math.min(2000, Math.max(2, Number(form.count) || 2))
      body.prefix = form.prefix.replace(/[^A-Za-z0-9]/g, '').slice(0, 10) || undefined
    } else {
      if (form.code.trim()) body.code = form.code.trim()
      else if (form.prefix.trim()) body.prefix = form.prefix.replace(/[^A-Za-z0-9]/g, '').slice(0, 10)
      body.maxRedemptions = form.maxRedemptions ? Number(form.maxRedemptions) : null
    }
    if (body.kind === 'pro_days' && !(body.proDays! >= 1 && body.proDays! <= 730)) return toast.error('Free Pro days must be 1–730')
    if (body.kind === 'percent_off' && !(body.percentOff! >= 5 && body.percentOff! <= 100)) return toast.error('Discount must be 5–100%')
    setSaving(true)
    try {
      const res = await api.createVoucher(body)
      toast.success(res.created === 1 ? `Voucher ${res.vouchers[0]?.code} created` : `${res.created} single-use codes created`)
      setCreateOpen(false)
      setCreated(res)
      setForm(emptyForm())
      load()
    } catch (e: any) {
      toast.error(e?.message ?? 'Could not create voucher')
    } finally {
      setSaving(false)
    }
  }

  const copy = async (text: string, what = 'Copied') => {
    try {
      await navigator.clipboard.writeText(text)
      toast.success(what)
    } catch {
      toast.warning('Copy failed — select and copy manually')
    }
  }

  const exportBatch = async (batchId: string) => {
    try {
      const { csv } = await api.exportVoucherBatch(batchId)
      downloadText(`3tabz-vouchers-${batchId}.csv`, csv)
    } catch (e: any) {
      toast.error(e?.message ?? 'Export failed')
    }
  }

  const openDetail = async (v: Voucher) => {
    try {
      setDetail({ v, rows: await api.getVoucherRedemptions(v.id) })
    } catch (e: any) {
      toast.error(e?.message ?? 'Could not load redemptions')
    }
  }

  const doToggle = async () => {
    if (!toggle) return
    try {
      await api.updateVoucher(toggle.id, { active: !toggle.active })
      toast.success(toggle.active ? `${toggle.code} disabled` : `${toggle.code} re-enabled`)
      load()
    } catch (e: any) {
      toast.error(e?.message ?? 'Update failed')
    } finally {
      setToggle(null)
    }
  }

  const value = (v: Voucher) => (v.kind === 'pro_days' ? `${v.proDays} days free Pro` : `${v.percentOff}% off`)

  return (
    <div className="max-w-[1200px] space-y-6">
      <SectionHeader
        title="Vouchers & discount codes"
        sub="Give free Pro time or a discount. Share codes in support groups, emails or with someone who can't afford Pro."
        action={<Button onClick={() => { setForm(emptyForm()); setCreateOpen(true) }}><Plus size={14} /> New voucher</Button>}
      />

      {stats && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-px">
          <StatCard label="Live codes" value={stats.liveCodes} />
          <StatCard label="All codes" value={stats.totalCodes} />
          <StatCard label="Redemptions" value={stats.totalRedemptions} accent />
          <StatCard label="Best campaign" value={stats.byCampaign[0]?.campaign ?? '—'} sub={stats.byCampaign[0] ? `${stats.byCampaign[0].conversionPct}% became paying` : undefined} />
        </div>
      )}

      <Card>
        <div className="flex flex-wrap items-center gap-2 mb-4">
          <div className="relative">
            <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[#666]" />
            <input
              value={search} onChange={e => { setPage(1); setSearch(e.target.value) }} placeholder="Search code…"
              className="bg-[#0d0d0d] border border-white/12 text-white text-sm pl-8 pr-3 py-2 outline-none focus:border-white/35 w-56"
            />
          </div>
          <select value={state} onChange={e => { setPage(1); setState(e.target.value) }} className="bg-[#0d0d0d] border border-white/12 text-white text-sm px-3 py-2">
            <option value="">All</option>
            <option value="live">Live</option>
            <option value="disabled">Disabled</option>
          </select>
          <span className="text-xs text-[#6b6b6b] ml-auto">{total} codes</span>
        </div>
        {err && <ErrorBanner message={err} onRetry={load} />}
        {loading ? <Loading /> : items.length === 0 ? (
          <Empty title="No vouchers yet" sub="Create a code like HOPE30 for 30 days of free Pro, or a batch of single-use codes for a support group." />
        ) : (
          <Table headers={['Code', 'Gives', 'Used', 'Campaign', 'Expires', 'State', '']}>
            {items.map(v => (
              <Tr key={v.id}>
                <Td>
                  <button onClick={() => copy(v.code, `${v.code} copied`)} className="font-mono text-white hover:text-accent inline-flex items-center gap-1.5">
                    {v.code} <Copy size={11} className="opacity-50" />
                  </button>
                  {v.batchId && <div className="text-[10px] text-[#6b6b6b] mt-0.5">batch {v.batchId}</div>}
                </Td>
                <Td>{value(v)}{v.newUsersOnly && <span className="block text-[10px] text-[#6b6b6b]">first-time Pro only</span>}</Td>
                <Td>{v.redeemedCount}{v.maxRedemptions ? ` / ${v.maxRedemptions}` : ''}</Td>
                <Td className="text-[#a3a3a3]">{v.campaign ?? '—'}</Td>
                <Td className="text-[#a3a3a3]">{fmtDate(v.expiresAt)}</Td>
                <Td><Badge color={stateColor(v.state)}>{v.state.replace('_', ' ')}</Badge></Td>
                <Td>
                  <div className="flex gap-1 justify-end">
                    <Button size="sm" variant="ghost" onClick={() => copy(`${WEB}/redeem?code=${encodeURIComponent(v.code)}`, 'Redeem link copied')}>Link</Button>
                    <Button size="sm" variant="ghost" onClick={() => openDetail(v)}><Eye size={12} /></Button>
                    {v.batchId && <Button size="sm" variant="ghost" onClick={() => exportBatch(v.batchId!)}><Download size={12} /></Button>}
                    <Button size="sm" variant={v.active ? 'danger' : 'secondary'} onClick={() => setToggle(v)}><Power size={12} /></Button>
                  </div>
                </Td>
              </Tr>
            ))}
          </Table>
        )}
        {total > 50 && (
          <div className="flex justify-end gap-2 mt-4">
            <Button size="sm" variant="secondary" disabled={page <= 1} onClick={() => setPage(p => p - 1)}>Previous</Button>
            <Button size="sm" variant="secondary" disabled={page * 50 >= total} onClick={() => setPage(p => p + 1)}>Next</Button>
          </div>
        )}
      </Card>

      {stats && stats.byCampaign.length > 0 && (
        <Card>
          <h3 className="text-sm font-semibold text-white mb-1">Campaign results</h3>
          <p className="text-xs text-[#6b6b6b] mb-4">Who redeemed, and how many later paid for Pro. Use this to judge which groups and messages are worth repeating.</p>
          <Table headers={['Campaign', 'Redemptions', 'People', 'Became paying', 'Conversion', 'Last used']}>
            {stats.byCampaign.map(c => (
              <Tr key={c.campaign}>
                <Td className="text-white">{c.campaign}</Td>
                <Td>{c.redemptions}</Td>
                <Td>{c.uniqueUsers}</Td>
                <Td>{c.convertedToPaid}</Td>
                <Td><Badge color={c.conversionPct >= 10 ? 'green' : c.conversionPct > 0 ? 'yellow' : 'gray'}>{c.conversionPct}%</Badge></Td>
                <Td className="text-[#a3a3a3]">{fmtDate(c.lastRedeemedAt)}</Td>
              </Tr>
            ))}
          </Table>
        </Card>
      )}

      <Modal
        open={createOpen} onClose={() => !saving && setCreateOpen(false)} title="New voucher" size="lg"
        footer={<><Button variant="secondary" size="sm" onClick={() => setCreateOpen(false)} disabled={saving}>Cancel</Button><Button size="sm" onClick={submit} disabled={saving}>{saving ? 'Creating…' : 'Create'}</Button></>}
      >
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-2">
            {(['single', 'batch'] as const).map(m => (
              <button key={m} onClick={() => set('mode', m)} className={`text-left border px-3 py-2.5 ${form.mode === m ? 'border-accent bg-accent/5' : 'border-white/12'}`}>
                <div className="text-sm text-white font-medium">{m === 'single' ? 'One shareable code' : 'Batch of single-use codes'}</div>
                <div className="text-xs text-[#6b6b6b]">{m === 'single' ? 'e.g. HOPE30 posted in a group' : 'One code per person, exported as CSV'}</div>
              </button>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Type">
              <select value={form.kind} onChange={e => set('kind', e.target.value)} className="bg-[#0d0d0d] border border-white/12 text-white text-sm px-3 py-2">
                <option value="pro_days">Free Pro days (works everywhere)</option>
                <option value="percent_off">Percent off web payment</option>
              </select>
            </Field>
            {form.kind === 'pro_days'
              ? <Field label="Free Pro days"><TextInput type="number" min={1} max={730} value={form.proDays} onChange={v => set('proDays', v)} /></Field>
              : <Field label="Discount %"><TextInput type="number" min={5} max={100} value={form.percentOff} onChange={v => set('percentOff', v)} /></Field>}
          </div>
          {form.mode === 'single' ? (
            <div className="grid grid-cols-2 gap-3">
              <Field label="Code (optional)" hint="Leave empty to generate one. Letters, numbers, dashes.">
                <TextInput value={form.code} onChange={v => set('code', v.toUpperCase())} placeholder="HOPE30" maxLength={32} />
              </Field>
              <Field label="Max uses (optional)" hint="Empty = unlimited">
                <TextInput type="number" min={1} value={form.maxRedemptions} onChange={v => set('maxRedemptions', v)} placeholder="500" />
              </Field>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              <Field label="How many codes"><TextInput type="number" min={2} max={2000} value={form.count} onChange={v => set('count', v)} /></Field>
              <Field label="Prefix" hint="e.g. HOPE → HOPE-K7QX-2MRT"><TextInput value={form.prefix} onChange={v => set('prefix', v.toUpperCase())} maxLength={10} /></Field>
            </div>
          )}
          <div className="grid grid-cols-2 gap-3">
            <Field label="Campaign tag" hint="Used for results, e.g. reddit-chronicillness-dec26">
              <TextInput value={form.campaign} onChange={v => set('campaign', v)} maxLength={80} />
            </Field>
            <Field label="Expires (optional)"><TextInput type="date" value={form.expiresAt} onChange={v => set('expiresAt', v)} /></Field>
          </div>
          <Field label="Internal note (optional)"><TextInput value={form.note} onChange={v => set('note', v)} maxLength={300} /></Field>
          <Checkbox checked={form.newUsersOnly} onChange={v => set('newUsersOnly', v)} label="Only for people who have never had Pro" hint="Stops existing subscribers using giveaway codes. Recommended for community giveaways." />
          {form.kind === 'percent_off' && (
            <p className="text-xs text-[#a3a3a3] border border-white/8 p-3">Discounts apply to web payments (Paystack passes and card checkout on 3tabz.com). App Store and Google Play prices cannot be discounted by our codes — use Apple Offer Codes or Play promo codes for in-store discounts.</p>
          )}
        </div>
      </Modal>

      <Modal open={!!created} onClose={() => setCreated(null)} title={created && created.created > 1 ? `${created.created} codes created` : 'Voucher created'} size="md"
        footer={<>
          {created?.batchId && <Button size="sm" variant="secondary" onClick={() => exportBatch(created.batchId!)}><Download size={12} /> Download CSV</Button>}
          <Button size="sm" onClick={() => setCreated(null)}>Done</Button>
        </>}>
        {created && created.created === 1 && created.vouchers[0] ? (
          <div className="space-y-3">
            <div className="border border-dashed border-accent/50 p-4 text-center">
              <Ticket size={18} className="mx-auto text-accent mb-1" />
              <div className="font-mono text-2xl text-white tracking-wider">{created.vouchers[0].code}</div>
            </div>
            <Button size="sm" variant="secondary" onClick={() => copy(`${WEB}/redeem?code=${encodeURIComponent(created.vouchers[0].code)}`, 'Redeem link copied')}>
              <Copy size={12} /> Copy redeem link
            </Button>
            <p className="text-xs text-[#6b6b6b]">People redeem at 3tabz.com/redeem (or in the Android app). Pro shows up in the app straight away.</p>
          </div>
        ) : (
          <p className="text-sm text-[#a3a3a3]">Download the CSV and hand out one code per person. Each code works once.</p>
        )}
      </Modal>

      <Modal open={!!detail} onClose={() => setDetail(null)} title={`Redemptions · ${detail?.v.code ?? ''}`} size="lg">
        {detail && (detail.rows.length === 0 ? <Empty title="Not redeemed yet" /> : (
          <Table headers={['When', 'Account', 'Where']}>
            {detail.rows.map((r, i) => (
              <Tr key={i}><Td>{fmtDate(r.at, true)}</Td><Td className="text-white">{r.email}</Td><Td className="text-[#a3a3a3]">{r.channel}</Td></Tr>
            ))}
          </Table>
        ))}
      </Modal>

      <ConfirmModal
        open={!!toggle} onClose={() => setToggle(null)} onConfirm={doToggle}
        title={toggle?.active ? 'Disable voucher?' : 'Re-enable voucher?'}
        message={toggle?.active ? `${toggle?.code} will stop working immediately. People who already redeemed keep their Pro time.` : `${toggle?.code} will work again.`}
        confirmLabel={toggle?.active ? 'Disable' : 'Enable'} danger={!!toggle?.active}
      />
    </div>
  )
}
