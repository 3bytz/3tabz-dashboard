'use client'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Mail, Plus, Send, Upload, Eye, Trash2, XCircle, Clock, Users } from 'lucide-react'
import { Badge, Button, Card, SectionHeader, StatCard, Table, Td, Tr } from '@/components/ui'
import { ConfirmModal, Modal } from '@/components/ui/Modal'
import { useToast } from '@/components/ui/Toast'
import { Checkbox, Empty, ErrorBanner, Field, Loading, Tabs, TextInput, fmtDate } from '@/components/ui/Form'
import { api, type Campaign, type CampaignAudience, type CampaignInput, type CampaignSegment, type Contact } from '@/lib/api'

const SEGMENTS: { value: CampaignSegment; label: string; hint: string }[] = [
  { value: 'all_users', label: 'All app users', hint: 'Everyone with a verified account' },
  { value: 'free_users', label: 'Free users', hint: 'Upgrade offers, Pro feature tours' },
  { value: 'pro_users', label: 'Pro members', hint: 'Thank-yous, new Pro features, review requests' },
  { value: 'lapsed_pro', label: 'Lapsed Pro', hint: 'Win-back: Pro or free trial ended' },
  { value: 'inactive_users', label: 'Inactive users', hint: 'Not signed in for N days' },
  { value: 'never_activated', label: 'App deleted / no device', hint: 'No working phone linked — send download links' },
  { value: 'new_users', label: 'New users', hint: 'Joined in the last N days (onboarding)' },
  { value: 'leads', label: 'Uploaded leads only', hint: 'People you invited from a list' },
  { value: 'leads_and_users', label: 'Leads + all users', hint: 'Big announcements' },
]

const TEMPLATES: { name: string; subject: string; heading: string; body: string; ctaLabel: string; ctaUrl: string; segment: CampaignSegment }[] = [
  {
    name: 'Community launch', segment: 'all_users',
    subject: '{{firstName}}, you don\'t have to manage this alone',
    heading: 'Meet the 3TABZ community',
    body: 'Hi {{firstName}},\n\nLiving with a long-term condition can feel lonely. So we built a place inside 3TABZ where you can talk to people who **get it** — groups for chronic pain and fatigue, sickle cell, diabetes, blood pressure, caregivers, and people still searching for a diagnosis.\n\nPost anonymously if you like, react with a hug, reply to others, and choose exactly which notifications you get.\n\nOpen the app and tap **Community** to say hello.',
    ctaLabel: 'Open 3TABZ', ctaUrl: 'https://3tabz.com/app',
  },
  {
    name: 'Come back (app deleted)', segment: 'never_activated',
    subject: 'Your health log is still here, {{firstName}}',
    heading: 'Pick up where you left off',
    body: 'Hi {{firstName}},\n\nIt looks like 3TABZ is no longer on your phone. Your medicines, reminders and history are safe — sign in again and everything comes back.\n\nSince you left we added a community, doctor-ready reports and reminders that work even offline.',
    ctaLabel: 'Reinstall 3TABZ', ctaUrl: 'https://3tabz.com/app',
  },
  {
    name: 'Upgrade to Pro', segment: 'free_users',
    subject: 'Walk into your next appointment prepared',
    heading: 'What Pro does for you',
    body: 'Hi {{firstName}},\n\nPro turns your daily logs into answers: **My patterns** shows what lines up with your bad days, the **doctor report** gives your clinician a clean one-page summary, and you can manage medicines for a child or parent too.\n\nIn Nigeria you can pay by bank transfer or USSD — no card needed.',
    ctaLabel: 'See Pro plans', ctaUrl: 'https://3tabz.com/subscribe',
  },
]

const emptyAudience = (): CampaignAudience => ({ segment: 'all_users', basis: 'consented_only', inactiveDays: 14, newWithinDays: 7, countries: [], leadTags: [] })

type Draft = CampaignInput & { id?: string }
const emptyDraft = (): Draft => ({ name: '', subject: '', preheader: '', heading: '', body: '', ctaLabel: '', ctaUrl: '', includeAppLinks: true, voucherCode: '', audience: emptyAudience() })

const statusColor = (s: Campaign['status']) => ({ draft: 'gray', scheduled: 'yellow', sending: 'accent', sent: 'green', cancelled: 'gray', failed: 'red' } as const)[s]

/* Small CSV parser: header detection, comma/semicolon/tab, quotes. */
function parseCsv(text: string): { email: string; name: string | null }[] {
  const lines = text.replace(/^﻿/, '').split(/\r?\n/).filter(l => l.trim())
  if (!lines.length) return []
  const delim = [',', ';', '\t'].sort((a, b) => lines[0].split(b).length - lines[0].split(a).length)[0]
  const split = (line: string) => {
    const out: string[] = []
    let cur = '', q = false
    for (let i = 0; i < line.length; i++) {
      const c = line[i]
      if (c === '"') { if (q && line[i + 1] === '"') { cur += '"'; i++ } else q = !q }
      else if (c === delim && !q) { out.push(cur); cur = '' }
      else cur += c
    }
    out.push(cur)
    return out.map(s => s.trim())
  }
  const first = split(lines[0]).map(h => h.toLowerCase())
  const hasHeader = first.some(h => /e-?mail/.test(h)) && !first.some(h => h.includes('@'))
  const emailIdx = hasHeader ? first.findIndex(h => /e-?mail/.test(h)) : split(lines[0]).findIndex(c => c.includes('@'))
  const nameIdx = hasHeader ? first.findIndex(h => /name/.test(h)) : -1
  const rows = (hasHeader ? lines.slice(1) : lines).map(split)
  return rows
    .map(r => {
      const email = (emailIdx >= 0 ? r[emailIdx] : r.find(c => c.includes('@'))) ?? ''
      const name = nameIdx >= 0 ? r[nameIdx] : r.find(c => c && !c.includes('@')) ?? null
      return { email: email.toLowerCase(), name: name || null }
    })
    .filter(r => r.email.includes('@'))
}

export default function CampaignsPage() {
  const toast = useToast()
  const [tab, setTab] = useState<'campaigns' | 'leads'>('campaigns')
  const [campaigns, setCampaigns] = useState<Campaign[]>([])
  const [loading, setLoading] = useState(true)
  const [err, setErr] = useState('')

  const [editorOpen, setEditorOpen] = useState(false)
  const [draft, setDraft] = useState<Draft>(emptyDraft())
  const [saving, setSaving] = useState(false)
  const [audienceCount, setAudienceCount] = useState<{ users: number; usersWithoutConsent: number; leads: number; total: number } | null>(null)
  const [counting, setCounting] = useState(false)
  const [preview, setPreview] = useState<{ subject: string; html: string } | null>(null)
  const [testTo, setTestTo] = useState('')
  const [sendTarget, setSendTarget] = useState<Campaign | null>(null)
  const [sendAt, setSendAt] = useState('')
  const [cancelTarget, setCancelTarget] = useState<Campaign | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<Campaign | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setErr('')
    try {
      setCampaigns(await api.getCampaigns())
    } catch (e: any) {
      setErr(e?.message ?? 'Could not load campaigns')
    } finally {
      setLoading(false)
    }
  }, [])
  useEffect(() => { load() }, [load])

  // Poll while anything is sending so progress updates live.
  useEffect(() => {
    if (!campaigns.some(c => c.status === 'sending')) return
    const t = setInterval(() => api.getCampaigns().then(setCampaigns).catch(() => undefined), 5000)
    return () => clearInterval(t)
  }, [campaigns])

  // Live audience size while editing.
  const audienceKey = JSON.stringify(draft.audience)
  useEffect(() => {
    if (!editorOpen) return
    setCounting(true)
    const t = setTimeout(() => {
      api.previewAudience(cleanAudience(draft.audience)).then(setAudienceCount).catch(() => setAudienceCount(null)).finally(() => setCounting(false))
    }, 400)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [audienceKey, editorOpen])

  const setD = (k: keyof Draft, v: any) => setDraft(d => ({ ...d, [k]: v }))
  const setA = (k: keyof CampaignAudience, v: any) => setDraft(d => ({ ...d, audience: { ...d.audience, [k]: v } }))

  function cleanAudience(a: CampaignAudience): CampaignAudience {
    const out: CampaignAudience = { segment: a.segment, basis: a.basis }
    if (a.segment === 'inactive_users') out.inactiveDays = Number(a.inactiveDays) || 14
    if (a.segment === 'new_users') out.newWithinDays = Number(a.newWithinDays) || 7
    if (a.countries?.length) out.countries = a.countries
    if ((a.segment === 'leads' || a.segment === 'leads_and_users') && a.leadTags?.length) out.leadTags = a.leadTags
    return out
  }

  const openNew = (tpl?: (typeof TEMPLATES)[number]) => {
    const d = emptyDraft()
    if (tpl) Object.assign(d, { name: tpl.name, subject: tpl.subject, heading: tpl.heading, body: tpl.body, ctaLabel: tpl.ctaLabel, ctaUrl: tpl.ctaUrl, audience: { ...emptyAudience(), segment: tpl.segment } })
    setDraft(d)
    setEditorOpen(true)
  }

  const openEdit = (c: Campaign) => {
    setDraft({ id: c.id, name: c.name, subject: c.subject, preheader: c.preheader ?? '', heading: c.heading, body: c.body, ctaLabel: c.ctaLabel ?? '', ctaUrl: c.ctaUrl ?? '', includeAppLinks: c.includeAppLinks, voucherCode: c.voucherCode ?? '', audience: { ...emptyAudience(), ...c.audience } })
    setEditorOpen(true)
  }

  const save = async (): Promise<Campaign | null> => {
    if (!draft.name.trim() || !draft.subject.trim() || !draft.heading.trim() || draft.body.trim().length < 10) {
      toast.error('Name, subject, heading and a message (10+ characters) are required')
      return null
    }
    const body: CampaignInput = {
      name: draft.name.trim(), subject: draft.subject.trim(), heading: draft.heading.trim(), body: draft.body,
      preheader: draft.preheader?.trim() || null,
      ctaLabel: draft.ctaLabel?.trim() || null, ctaUrl: draft.ctaUrl?.trim() || null,
      includeAppLinks: draft.includeAppLinks, voucherCode: draft.voucherCode?.trim() || null,
      audience: cleanAudience(draft.audience),
    }
    setSaving(true)
    try {
      const c = draft.id ? await api.updateCampaign(draft.id, body) : await api.createCampaign(body)
      setDraft(d => ({ ...d, id: c.id }))
      toast.success('Campaign saved')
      load()
      return c
    } catch (e: any) {
      toast.error(e?.message ?? 'Could not save campaign')
      return null
    } finally {
      setSaving(false)
    }
  }

  const showPreview = async () => {
    const c = await save()
    if (!c) return
    try {
      setPreview(await api.previewCampaign(c.id))
    } catch (e: any) {
      toast.error(e?.message ?? 'Preview failed')
    }
  }

  const sendTest = async () => {
    if (!/^\S+@\S+\.\S+$/.test(testTo)) return toast.error('Enter an email for the test')
    const c = await save()
    if (!c) return
    try {
      await api.testCampaign(c.id, testTo)
      toast.success(`Test sent to ${testTo}`)
    } catch (e: any) {
      toast.error(e?.message ?? 'Test send failed')
    }
  }

  const confirmSend = async () => {
    if (!sendTarget) return
    try {
      const at = sendAt ? new Date(sendAt).toISOString() : null
      await api.scheduleCampaign(sendTarget.id, at)
      toast.success(at ? `Scheduled for ${fmtDate(at, true)}` : 'Sending now — progress updates below')
      setSendTarget(null)
      setSendAt('')
      setEditorOpen(false)
      load()
    } catch (e: any) {
      toast.error(e?.message ?? 'Could not send')
    }
  }

  const confirmCancel = async () => {
    if (!cancelTarget) return
    try {
      await api.cancelCampaign(cancelTarget.id)
      toast.info('Campaign cancelled')
      load()
    } catch (e: any) {
      toast.error(e?.message ?? 'Could not cancel')
    } finally {
      setCancelTarget(null)
    }
  }

  const confirmDelete = async () => {
    if (!deleteTarget) return
    try {
      await api.deleteCampaign(deleteTarget.id)
      toast.success('Draft deleted')
      load()
    } catch (e: any) {
      toast.error(e?.message ?? 'Could not delete')
    } finally {
      setDeleteTarget(null)
    }
  }

  const totals = useMemo(() => campaigns.reduce((a, c) => ({ sent: a.sent + (c.stats?.sent ?? 0), failed: a.failed + (c.stats?.failed ?? 0) }), { sent: 0, failed: 0 }), [campaigns])
  const editable = (c: Campaign) => c.status === 'draft' || c.status === 'scheduled' || c.status === 'failed'

  return (
    <div className="max-w-[1200px] space-y-6">
      <SectionHeader
        title="Email campaigns"
        sub="Invite people, announce features and bring back people who deleted the app. Every email has one-click unsubscribe."
        action={tab === 'campaigns' ? <Button onClick={() => openNew()}><Plus size={14} /> New campaign</Button> : undefined}
      />
      <Tabs value={tab} onChange={setTab} tabs={[{ value: 'campaigns', label: 'Campaigns', count: campaigns.length }, { value: 'leads', label: 'Leads (uploaded emails)' }]} />

      {tab === 'leads' ? <LeadsTab /> : (
        <>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-px">
            <StatCard label="Campaigns" value={campaigns.length} />
            <StatCard label="Emails sent" value={totals.sent.toLocaleString()} accent />
            <StatCard label="Failed" value={totals.failed.toLocaleString()} />
            <StatCard label="Sending now" value={campaigns.filter(c => c.status === 'sending').length} />
          </div>

          <Card>
            <p className="text-xs text-[#6b6b6b] mb-3">Start from a template:</p>
            <div className="flex flex-wrap gap-2 mb-5">
              {TEMPLATES.map(t => <Button key={t.name} size="sm" variant="secondary" onClick={() => openNew(t)}><Mail size={12} /> {t.name}</Button>)}
            </div>
            {err && <ErrorBanner message={err} onRetry={load} />}
            {loading ? <Loading /> : campaigns.length === 0 ? <Empty title="No campaigns yet" sub="Pick a template above to get started." /> : (
              <Table headers={['Campaign', 'Audience', 'Status', 'Progress', 'When', '']}>
                {campaigns.map(c => {
                  const done = (c.stats?.sent ?? 0) + (c.stats?.failed ?? 0) + (c.stats?.skippedSuppressed ?? 0)
                  const pct = c.stats?.targeted ? Math.min(100, Math.round((done / c.stats.targeted) * 100)) : 0
                  return (
                    <Tr key={c.id}>
                      <Td><div className="text-white">{c.name}</div><div className="text-xs text-[#6b6b6b] truncate max-w-[280px]">{c.subject}</div></Td>
                      <Td className="text-[#a3a3a3]">{SEGMENTS.find(s => s.value === c.audience.segment)?.label}{c.audience.basis === 'soft_opt_in' && <span className="block text-[10px]">incl. soft opt-in</span>}</Td>
                      <Td><Badge color={statusColor(c.status) as any}>{c.status}</Badge>{c.lastError && <div className="text-[10px] text-red-400 mt-1 max-w-[180px]">{c.lastError}</div>}</Td>
                      <Td>
                        {c.status === 'draft' ? '—' : (
                          <div className="w-40">
                            <div className="h-1.5 bg-white/8"><div className="h-1.5 bg-accent" style={{ width: `${pct}%` }} /></div>
                            <div className="text-[11px] text-[#8a8a8a] mt-1">{c.stats?.sent ?? 0} sent · {c.stats?.failed ?? 0} failed · {c.stats?.skippedSuppressed ?? 0} unsubscribed</div>
                          </div>
                        )}
                      </Td>
                      <Td className="text-[#a3a3a3] text-xs">{c.status === 'scheduled' ? `Scheduled ${fmtDate(c.scheduledAt, true)}` : c.finishedAt ? fmtDate(c.finishedAt, true) : fmtDate(c.createdAt)}</Td>
                      <Td>
                        <div className="flex gap-1 justify-end">
                          {editable(c) && <Button size="sm" variant="secondary" onClick={() => openEdit(c)}>Edit</Button>}
                          {editable(c) && <Button size="sm" onClick={() => setSendTarget(c)}><Send size={12} /> Send</Button>}
                          {(c.status === 'scheduled' || c.status === 'sending') && <Button size="sm" variant="danger" onClick={() => setCancelTarget(c)}><XCircle size={12} /> Cancel</Button>}
                          {(c.status === 'draft' || c.status === 'cancelled') && <Button size="sm" variant="ghost" onClick={() => setDeleteTarget(c)}><Trash2 size={12} /></Button>}
                        </div>
                      </Td>
                    </Tr>
                  )
                })}
              </Table>
            )}
          </Card>
        </>
      )}

      <Modal
        open={editorOpen} onClose={() => !saving && setEditorOpen(false)} title={draft.id ? 'Edit campaign' : 'New campaign'} size="xl"
        footer={<>
          <Button variant="secondary" size="sm" onClick={() => setEditorOpen(false)} disabled={saving}>Close</Button>
          <Button variant="secondary" size="sm" onClick={showPreview} disabled={saving}><Eye size={12} /> Preview</Button>
          <Button size="sm" onClick={save} disabled={saving}>{saving ? 'Saving…' : 'Save draft'}</Button>
        </>}
      >
        <div className="grid md:grid-cols-[1fr_300px] gap-6">
          <div className="space-y-3">
            <Field label="Internal name"><TextInput value={draft.name} onChange={v => setD('name', v)} maxLength={120} placeholder="Community launch — Dec" /></Field>
            <Field label="Subject" hint="Use {{firstName}} to personalise."><TextInput value={draft.subject} onChange={v => setD('subject', v)} maxLength={140} /></Field>
            <Field label="Preview text (optional)" hint="Shown next to the subject in most inboxes."><TextInput value={draft.preheader ?? ''} onChange={v => setD('preheader', v)} maxLength={160} /></Field>
            <Field label="Heading"><TextInput value={draft.heading} onChange={v => setD('heading', v)} maxLength={140} /></Field>
            <Field label="Message" hint="Blank line = new paragraph. **bold** and [link text](https://...) are supported.">
              <textarea value={draft.body} onChange={e => setD('body', e.target.value)} rows={10} maxLength={8000}
                className="w-full bg-[#0d0d0d] border border-white/12 text-white text-sm px-3 py-2 outline-none focus:border-white/35 font-mono leading-relaxed" />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Button label (optional)"><TextInput value={draft.ctaLabel ?? ''} onChange={v => setD('ctaLabel', v)} maxLength={40} placeholder="Open 3TABZ" /></Field>
              <Field label="Button link"><TextInput value={draft.ctaUrl ?? ''} onChange={v => setD('ctaUrl', v)} maxLength={500} placeholder="https://3tabz.com/app" /></Field>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Voucher code (optional)" hint="Shown as a redeem box. Create it on the Vouchers page first."><TextInput value={draft.voucherCode ?? ''} onChange={v => setD('voucherCode', v.toUpperCase())} maxLength={40} /></Field>
              <div className="pt-6"><Checkbox checked={!!draft.includeAppLinks} onChange={v => setD('includeAppLinks', v)} label="Add App Store & Google Play buttons" hint="For people who deleted the app or haven't installed it." /></div>
            </div>
          </div>

          <div className="space-y-3 border-l border-white/8 md:pl-5">
            <h4 className="text-xs uppercase tracking-wider text-[#a3a3a3] font-semibold flex items-center gap-1.5"><Users size={12} /> Audience</h4>
            <div className="space-y-1.5">
              {SEGMENTS.map(s => (
                <button key={s.value} onClick={() => setA('segment', s.value)} className={`w-full text-left border px-3 py-2 ${draft.audience.segment === s.value ? 'border-accent bg-accent/5' : 'border-white/10 hover:border-white/25'}`}>
                  <div className="text-sm text-white">{s.label}</div>
                  <div className="text-[11px] text-[#6b6b6b]">{s.hint}</div>
                </button>
              ))}
            </div>
            {draft.audience.segment === 'inactive_users' && <Field label="Inactive for (days)"><TextInput type="number" min={1} max={365} value={draft.audience.inactiveDays ?? 14} onChange={v => setA('inactiveDays', Number(v))} /></Field>}
            {draft.audience.segment === 'new_users' && <Field label="Joined within (days)"><TextInput type="number" min={1} max={365} value={draft.audience.newWithinDays ?? 7} onChange={v => setA('newWithinDays', Number(v))} /></Field>}
            {(draft.audience.segment === 'leads' || draft.audience.segment === 'leads_and_users') && (
              <Field label="Lead tags (optional)" hint="Comma separated"><TextInput value={(draft.audience.leadTags ?? []).join(', ')} onChange={v => setA('leadTags', v.split(',').map(t => t.trim()).filter(Boolean))} /></Field>
            )}
            {draft.audience.segment !== 'leads' && (
              <>
                <Field label="Countries (optional)" hint="2-letter codes, e.g. NG, GH"><TextInput value={(draft.audience.countries ?? []).join(', ')} onChange={v => setA('countries', v.toUpperCase().split(',').map(t => t.trim()).filter(c => /^[A-Z]{2}$/.test(c)))} /></Field>
                <Field label="Consent">
                  <select value={draft.audience.basis} onChange={e => setA('basis', e.target.value)} className="bg-[#0d0d0d] border border-white/12 text-white text-sm px-3 py-2">
                    <option value="consented_only">Only users who opted in to product emails</option>
                    <option value="soft_opt_in">Also existing users who haven&apos;t opted out</option>
                  </select>
                </Field>
                {draft.audience.basis === 'soft_opt_in' && <p className="text-[11px] text-yellow-300/80 leading-relaxed">Soft opt-in is only for messages about 3TABZ itself (new features, your account). Never use it for third-party offers. Everyone can unsubscribe in one click.</p>}
              </>
            )}
            <div className="border border-white/10 p-3">
              <div className="text-xs text-[#8a8a8a]">Will receive</div>
              <div className="text-2xl font-display font-bold text-white">{counting ? '…' : (audienceCount?.total ?? '—').toLocaleString()}</div>
              {audienceCount && <div className="text-[11px] text-[#6b6b6b]">{audienceCount.users.toLocaleString()} users · {audienceCount.leads.toLocaleString()} leads{audienceCount.usersWithoutConsent > 0 && draft.audience.basis === 'consented_only' ? ` · ${audienceCount.usersWithoutConsent.toLocaleString()} more haven't opted in` : ''}</div>}
            </div>
            <div className="border border-white/10 p-3 space-y-2">
              <div className="text-xs text-[#8a8a8a]">Send a test</div>
              <TextInput value={testTo} onChange={setTestTo} placeholder="you@3tabz.com" type="email" />
              <Button size="sm" variant="secondary" onClick={sendTest} disabled={saving}><Send size={12} /> Send test</Button>
            </div>
            {draft.id && <Button size="sm" className="w-full justify-center" onClick={async () => { const c = await save(); if (c) setSendTarget(c) }}><Send size={12} /> Send or schedule…</Button>}
          </div>
        </div>
      </Modal>

      <Modal open={!!preview} onClose={() => setPreview(null)} title={`Preview · ${preview?.subject ?? ''}`} size="xl">
        {preview && <iframe title="Email preview" sandbox="" srcDoc={preview.html} className="w-full h-[70vh] bg-white" />}
      </Modal>

      <Modal open={!!sendTarget} onClose={() => setSendTarget(null)} title="Send campaign" size="sm"
        footer={<><Button variant="secondary" size="sm" onClick={() => setSendTarget(null)}>Cancel</Button><Button size="sm" onClick={confirmSend}>{sendAt ? <><Clock size={12} /> Schedule</> : <><Send size={12} /> Send now</>}</Button></>}>
        <div className="space-y-3">
          <p className="text-sm text-[#d4d4d4]">“{sendTarget?.name}” goes to <b>{sendTarget?.stats?.targeted || audienceCount?.total || 'the selected'}</b> people. This cannot be undone once sent.</p>
          <Field label="Schedule for later (optional)" hint="Leave empty to send now. Your local time."><TextInput type="datetime-local" value={sendAt} onChange={setSendAt} /></Field>
          <p className="text-[11px] text-[#6b6b6b]">Only super admins can send. Unsubscribed and bounced addresses are skipped automatically.</p>
        </div>
      </Modal>

      <ConfirmModal open={!!cancelTarget} onClose={() => setCancelTarget(null)} onConfirm={confirmCancel} title="Cancel campaign?" message="Emails already sent stay sent. Nothing more goes out." confirmLabel="Cancel campaign" danger />
      <ConfirmModal open={!!deleteTarget} onClose={() => setDeleteTarget(null)} onConfirm={confirmDelete} title="Delete draft?" message={`“${deleteTarget?.name}” will be removed.`} confirmLabel="Delete" danger />
    </div>
  )
}

function LeadsTab() {
  const toast = useToast()
  const [items, setItems] = useState<Contact[]>([])
  const [total, setTotal] = useState(0)
  const [tags, setTags] = useState<string[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [open, setOpen] = useState(false)
  const [rows, setRows] = useState<{ email: string; name: string | null }[]>([])
  const [fileName, setFileName] = useState('')
  const [source, setSource] = useState('')
  const [basis, setBasis] = useState<'consent' | 'legitimate_interest'>('consent')
  const [tagStr, setTagStr] = useState('')
  const [attest, setAttest] = useState(false)
  const [busy, setBusy] = useState(false)
  const [progress, setProgress] = useState('')
  const [delTarget, setDelTarget] = useState<Contact | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const r = await api.getContacts({ search })
      setItems(r.items); setTotal(r.total); setTags(r.tags)
    } catch (e: any) {
      toast.error(e?.message ?? 'Could not load leads')
    } finally {
      setLoading(false)
    }
    // toast is intentionally not a dependency (its identity changes whenever a toast shows)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search])
  useEffect(() => { load() }, [load])

  const onFile = async (f?: File | null) => {
    if (!f) return
    if (f.size > 5_000_000) return toast.error('File is larger than 5 MB. Split it into smaller files.')
    const parsed = parseCsv(await f.text())
    setRows(parsed)
    setFileName(f.name)
    if (!parsed.length) toast.warning('No email addresses found in that file')
  }

  const upload = async () => {
    if (!rows.length) return toast.error('Choose a CSV file first')
    if (source.trim().length < 3) return toast.error('Say where these emails came from')
    if (!attest) return toast.error('Please confirm you have permission to email these people')
    setBusy(true)
    const sum = { inserted: 0, invalid: 0, suppressed: 0, existingUsers: 0, alreadyInList: 0 }
    try {
      for (let i = 0; i < rows.length; i += 2000) {
        setProgress(`Uploading ${Math.min(i + 2000, rows.length)} of ${rows.length}…`)
        const r = await api.importContacts({ rows: rows.slice(i, i + 2000), source: source.trim(), lawfulBasis: basis, tags: tagStr.split(',').map(t => t.trim()).filter(Boolean), attest })
        sum.inserted += r.inserted; sum.invalid += r.invalid; sum.suppressed += r.suppressed; sum.existingUsers += r.existingUsers; sum.alreadyInList += r.alreadyInList
      }
      toast.success(`${sum.inserted} new leads added · ${sum.existingUsers} already use 3TABZ · ${sum.suppressed} unsubscribed earlier · ${sum.invalid} invalid`)
      setOpen(false); setRows([]); setFileName(''); setAttest(false)
      load()
    } catch (e: any) {
      toast.error(e?.message ?? 'Upload failed')
    } finally {
      setBusy(false); setProgress('')
    }
  }

  const del = async () => {
    if (!delTarget) return
    try { await api.deleteContact(delTarget.id); toast.success('Lead removed'); load() } catch (e: any) { toast.error(e?.message ?? 'Failed') } finally { setDelTarget(null) }
  }

  return (
    <Card>
      <div className="flex flex-wrap items-center gap-2 mb-4">
        <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search email…" className="bg-[#0d0d0d] border border-white/12 text-white text-sm px-3 py-2 outline-none w-56" />
        {tags.length > 0 && <span className="text-xs text-[#6b6b6b]">Tags: {tags.join(', ')}</span>}
        <span className="text-xs text-[#6b6b6b] ml-auto">{total} leads</span>
        <Button size="sm" onClick={() => setOpen(true)}><Upload size={12} /> Upload CSV</Button>
      </div>
      {loading ? <Loading /> : items.length === 0 ? <Empty title="No leads yet" sub="Upload a CSV of people who asked to hear from 3TABZ (event sign-ups, waitlists, partner clinics with consent). Existing users are skipped automatically." /> : (
        <Table headers={['Email', 'Name', 'Tags', 'Source', 'Status', 'Last emailed', '']}>
          {items.map(c => (
            <Tr key={c.id}>
              <Td className="text-white">{c.email}</Td>
              <Td className="text-[#a3a3a3]">{c.name ?? '—'}</Td>
              <Td className="text-[#a3a3a3] text-xs">{c.tags.join(', ') || '—'}</Td>
              <Td className="text-[#a3a3a3] text-xs">{c.source}</Td>
              <Td><Badge color={c.status === 'subscribed' ? 'green' : 'gray'}>{c.status}</Badge></Td>
              <Td className="text-[#a3a3a3] text-xs">{fmtDate(c.lastEmailedAt)}</Td>
              <Td><Button size="sm" variant="ghost" onClick={() => setDelTarget(c)}><Trash2 size={12} /></Button></Td>
            </Tr>
          ))}
        </Table>
      )}

      <Modal open={open} onClose={() => !busy && setOpen(false)} title="Upload leads" size="md"
        footer={<><Button variant="secondary" size="sm" onClick={() => setOpen(false)} disabled={busy}>Cancel</Button><Button size="sm" onClick={upload} disabled={busy || !rows.length}>{busy ? progress || 'Uploading…' : `Add ${rows.length || ''} leads`}</Button></>}>
        <div className="space-y-4">
          <div>
            <input ref={fileRef} type="file" accept=".csv,text/csv,.txt" className="hidden" onChange={e => onFile(e.target.files?.[0])} />
            <Button variant="secondary" size="sm" onClick={() => fileRef.current?.click()}><Upload size={12} /> Choose CSV</Button>
            <p className="text-xs text-[#6b6b6b] mt-2">{fileName ? `${fileName}: ${rows.length} email addresses found` : 'Columns: email (required), name (optional). Header row optional. Comma, semicolon or tab.'}</p>
          </div>
          <Field label="Where did these emails come from?"><TextInput value={source} onChange={setSource} maxLength={120} placeholder="Sickle cell awareness walk sign-up sheet, Dec 2026" /></Field>
          <Field label="Lawful basis">
            <select value={basis} onChange={e => setBasis(e.target.value as any)} className="bg-[#0d0d0d] border border-white/12 text-white text-sm px-3 py-2">
              <option value="consent">They agreed to receive emails from 3TABZ</option>
              <option value="legitimate_interest">Legitimate interest (existing relationship)</option>
            </select>
          </Field>
          <Field label="Tags (optional)" hint="Comma separated, e.g. lagos-event, caregivers"><TextInput value={tagStr} onChange={setTagStr} /></Field>
          <Checkbox checked={attest} onChange={setAttest} label="I confirm these people agreed to hear from 3TABZ (or we have another lawful basis). This is not a bought or scraped list." hint="Required by Nigeria's NDPA 2023, GDPR and anti-spam rules. Every email includes one-click unsubscribe." />
        </div>
      </Modal>
      <ConfirmModal open={!!delTarget} onClose={() => setDelTarget(null)} onConfirm={del} title="Remove lead?" message={`${delTarget?.email} will be removed from your leads.`} confirmLabel="Remove" danger />
    </Card>
  )
}
