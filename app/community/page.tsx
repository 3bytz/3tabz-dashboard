'use client'
import { useCallback, useEffect, useState } from 'react'
import { AlertTriangle, Ban, Check, EyeOff, Pin, Plus, RotateCcw, Trash2 } from 'lucide-react'
import { Badge, Button, Card, SectionHeader, StatCard, Table, Td, Tr } from '@/components/ui'
import { ConfirmModal, Modal } from '@/components/ui/Modal'
import { useToast } from '@/components/ui/Toast'
import { Checkbox, Empty, ErrorBanner, Field, Loading, Tabs, TextInput, fmtDate } from '@/components/ui/Form'
import { api, type CommunityGroupAdmin, type CommunityQueueItem, type CommunityStats } from '@/lib/api'

type Tab = 'review' | 'reports' | 'groups'
type Action = 'approve' | 'hide' | 'remove' | 'restore' | 'pin' | 'unpin'

const emptyGroup = (): Omit<CommunityGroupAdmin, 'id' | 'memberCount' | 'postCount'> => ({ slug: '', name: '', description: '', icon: 'users', color: '#5B7A61', rules: [], isActive: true, sortOrder: 200 })

export default function CommunityPage() {
  const toast = useToast()
  const [tab, setTab] = useState<Tab>('review')
  const [stats, setStats] = useState<CommunityStats | null>(null)
  const [queue, setQueue] = useState<CommunityQueueItem[]>([])
  const [groups, setGroups] = useState<CommunityGroupAdmin[]>([])
  const [loading, setLoading] = useState(true)
  const [err, setErr] = useState('')
  const [confirm, setConfirm] = useState<{ item: CommunityQueueItem; action: Action } | null>(null)
  const [banFor, setBanFor] = useState<CommunityQueueItem | null>(null)
  const [banDays, setBanDays] = useState('7')
  const [banReason, setBanReason] = useState('')
  const [groupEdit, setGroupEdit] = useState<ReturnType<typeof emptyGroup> | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setErr('')
    try {
      const [s, q, g] = await Promise.all([
        api.getCommunityStats(),
        tab === 'groups' ? Promise.resolve([]) : api.getCommunityQueue(tab),
        tab === 'groups' ? api.getCommunityGroups() : Promise.resolve([] as CommunityGroupAdmin[]),
      ])
      setStats(s)
      setQueue(q)
      setGroups(g)
    } catch (e: any) {
      setErr(e?.message ?? 'Could not load community')
    } finally {
      setLoading(false)
    }
  }, [tab])
  useEffect(() => { load() }, [load])

  const moderate = async (item: CommunityQueueItem, action: Action) => {
    try {
      await api.moderateCommunity(item.targetType, item.targetId, action)
      toast.success({ approve: 'Approved', hide: 'Hidden from members', remove: 'Removed', restore: 'Restored', pin: 'Pinned to the top', unpin: 'Unpinned' }[action])
      setQueue(q => q.filter(x => x.targetId !== item.targetId || action === 'pin' || action === 'unpin'))
      api.getCommunityStats().then(setStats).catch(() => undefined)
    } catch (e: any) {
      toast.error(e?.message ?? 'Action failed')
    }
  }

  const ban = async () => {
    if (!banFor) return
    if (banReason.trim().length < 3) return toast.error('Add a short reason')
    try {
      const r = await api.banCommunityAuthor(banFor.targetType, banFor.targetId, Number(banDays) || 7, banReason.trim())
      toast.warning(`Author can't post until ${fmtDate(r.bannedUntil)}`)
      setBanFor(null)
      setBanReason('')
    } catch (e: any) {
      toast.error(e?.message ?? 'Could not ban')
    }
  }

  const saveGroup = async () => {
    if (!groupEdit) return
    try {
      setGroups(await api.saveCommunityGroup({ ...groupEdit, rules: groupEdit.rules.filter(Boolean) }))
      toast.success('Group saved')
      setGroupEdit(null)
    } catch (e: any) {
      toast.error(e?.message ?? 'Could not save group')
    }
  }

  return (
    <div className="max-w-[1100px] space-y-6">
      <SectionHeader title="Community" sub="Peer-support groups in the app. Text only. Crisis posts are flagged first — reach out, don't just remove." />
      {stats && (
        <div className="grid grid-cols-2 md:grid-cols-6 gap-px">
          <StatCard label="Members" value={stats.members} />
          <StatCard label="Posts · 7d" value={stats.posts7d} />
          <StatCard label="Replies · 7d" value={stats.replies7d} />
          <StatCard label="Needs review" value={stats.needsReview} accent={stats.needsReview > 0} />
          <StatCard label="Open reports" value={stats.openReports} />
          <StatCard label="Crisis flags" value={stats.crisisOpen} accent={stats.crisisOpen > 0} />
        </div>
      )}
      <Tabs value={tab} onChange={setTab} tabs={[
        { value: 'review', label: 'Needs review', count: stats?.needsReview },
        { value: 'reports', label: 'Reported', count: stats?.openReports },
        { value: 'groups', label: 'Groups' },
      ]} />
      {err && <ErrorBanner message={err} onRetry={load} />}

      {loading ? <Loading /> : tab === 'groups' ? (
        <Card>
          <div className="flex justify-end mb-3"><Button size="sm" onClick={() => setGroupEdit(emptyGroup())}><Plus size={12} /> New group</Button></div>
          <Table headers={['Group', 'Members', 'Posts', 'Order', 'Status', '']}>
            {groups.map(g => (
              <Tr key={g.id}>
                <Td><div className="flex items-center gap-2"><span className="w-2.5 h-2.5 rounded-full" style={{ background: g.color }} /><span className="text-white">{g.name}</span></div><div className="text-xs text-[#6b6b6b] max-w-md">{g.description}</div></Td>
                <Td>{g.memberCount}</Td><Td>{g.postCount}</Td><Td>{g.sortOrder}</Td>
                <Td><Badge color={g.isActive ? 'green' : 'gray'}>{g.isActive ? 'active' : 'hidden'}</Badge></Td>
                <Td><Button size="sm" variant="secondary" onClick={() => setGroupEdit({ slug: g.slug, name: g.name, description: g.description, icon: g.icon, color: g.color, rules: g.rules, isActive: g.isActive, sortOrder: g.sortOrder })}>Edit</Button></Td>
              </Tr>
            ))}
          </Table>
        </Card>
      ) : queue.length === 0 ? <Empty title="All clear" sub={tab === 'review' ? 'Nothing waiting for review.' : 'No open reports.'} /> : (
        <div className="space-y-3">
          {queue.map(item => item.content && (
            <Card key={item.targetType + item.targetId} className={item.content.flags.crisis ? 'border-red-800' : undefined}>
              <div className="flex items-start gap-4">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap mb-1">
                    <Badge>{item.targetType}</Badge>
                    {item.content.group && <span className="text-xs text-[#a3a3a3]">{item.content.group}</span>}
                    {item.content.flags.crisis && <Badge color="red"><AlertTriangle size={10} className="mr-1" /> possible crisis</Badge>}
                    {item.content.flags.emergency && <Badge color="red">emergency symptoms</Badge>}
                    {item.content.flags.dosing && <Badge color="yellow">dosing talk</Badge>}
                    {item.content.status !== 'visible' && <Badge color="gray">{item.content.status}</Badge>}
                    {(item.reportCount ?? item.content.reportCount) > 0 && <Badge color="yellow">{item.reportCount ?? item.content.reportCount} reports{item.reasons?.length ? `: ${item.reasons.join(', ')}` : ''}</Badge>}
                  </div>
                  {item.content.title && <div className="text-white font-medium">{item.content.title}</div>}
                  <p className="text-sm text-[#d4d4d4] whitespace-pre-wrap mt-1 leading-relaxed">{item.content.body}</p>
                  {!!item.notes?.length && <p className="text-xs text-[#8a8a8a] mt-2">Reporter notes: {item.notes.join(' · ')}</p>}
                  <p className="text-xs text-[#6b6b6b] mt-2">by {item.content.authorHandle}{item.content.anonymousToMembers ? ' (posted anonymously)' : ''} · {fmtDate(item.content.createdAt, true)}</p>
                  {item.content.flags.crisis && <p className="text-xs text-red-300 mt-2">The author was shown crisis-line numbers. Consider a kind reply from the 3TABZ team and keep the post up unless it breaks the rules.</p>}
                </div>
                <div className="flex flex-col gap-1.5 shrink-0">
                  <Button size="sm" onClick={() => moderate(item, item.content!.status === 'visible' ? 'approve' : 'restore')}>{item.content.status === 'visible' ? <><Check size={12} /> Keep</> : <><RotateCcw size={12} /> Restore</>}</Button>
                  {item.content.status === 'visible' && <Button size="sm" variant="secondary" onClick={() => moderate(item, 'hide')}><EyeOff size={12} /> Hide</Button>}
                  {item.targetType === 'post' && item.content.status === 'visible' && <Button size="sm" variant="ghost" onClick={() => moderate(item, 'pin')}><Pin size={12} /> Pin</Button>}
                  <Button size="sm" variant="danger" onClick={() => setConfirm({ item, action: 'remove' })}><Trash2 size={12} /> Remove</Button>
                  <Button size="sm" variant="ghost" onClick={() => { setBanDays('7'); setBanReason(''); setBanFor(item) }}><Ban size={12} /> Ban author</Button>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      <ConfirmModal open={!!confirm} onClose={() => setConfirm(null)} onConfirm={() => { if (confirm) moderate(confirm.item, confirm.action); setConfirm(null) }}
        title="Remove this content?" message="It disappears for everyone. The author can still see that it was removed." confirmLabel="Remove" danger />

      <Modal open={!!banFor} onClose={() => setBanFor(null)} title="Ban author from the community" size="sm"
        footer={<><Button size="sm" variant="secondary" onClick={() => setBanFor(null)}>Cancel</Button><Button size="sm" variant="danger" onClick={ban}>Ban</Button></>}>
        <div className="space-y-3">
          <Field label="Days"><select value={banDays} onChange={e => setBanDays(e.target.value)} className="bg-[#0d0d0d] border border-white/12 text-white text-sm px-3 py-2">
            {['1', '7', '30', '90', '3650'].map(d => <option key={d} value={d}>{d === '3650' ? 'Permanent' : `${d} days`}</option>)}
          </select></Field>
          <Field label="Reason"><TextInput value={banReason} onChange={setBanReason} maxLength={200} placeholder="Harassment, selling medicines…" /></Field>
          <p className="text-xs text-[#6b6b6b]">They keep using the rest of 3TABZ (reminders, logs). Only posting is blocked.</p>
        </div>
      </Modal>

      <Modal open={!!groupEdit} onClose={() => setGroupEdit(null)} title={groupEdit?.slug && groups.some(g => g.slug === groupEdit.slug) ? 'Edit group' : 'New group'} size="md"
        footer={<><Button size="sm" variant="secondary" onClick={() => setGroupEdit(null)}>Cancel</Button><Button size="sm" onClick={saveGroup}>Save</Button></>}>
        {groupEdit && (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <Field label="Name"><TextInput value={groupEdit.name} onChange={v => setGroupEdit({ ...groupEdit, name: v })} maxLength={60} /></Field>
              <Field label="Slug" hint="lowercase-with-dashes"><TextInput value={groupEdit.slug} onChange={v => setGroupEdit({ ...groupEdit, slug: v.toLowerCase().replace(/[^a-z0-9-]/g, '') })} maxLength={40} /></Field>
            </div>
            <Field label="Description"><textarea rows={3} value={groupEdit.description} onChange={e => setGroupEdit({ ...groupEdit, description: e.target.value })} maxLength={300} className="w-full bg-[#0d0d0d] border border-white/12 text-white text-sm px-3 py-2" /></Field>
            <div className="grid grid-cols-3 gap-3">
              <Field label="Colour"><input type="color" value={groupEdit.color} onChange={e => setGroupEdit({ ...groupEdit, color: e.target.value })} className="h-9 w-full bg-transparent" /></Field>
              <Field label="Icon" hint="lucide name"><TextInput value={groupEdit.icon} onChange={v => setGroupEdit({ ...groupEdit, icon: v })} maxLength={30} /></Field>
              <Field label="Order"><TextInput type="number" value={groupEdit.sortOrder} onChange={v => setGroupEdit({ ...groupEdit, sortOrder: Number(v) })} /></Field>
            </div>
            <Field label="Rules" hint="One per line (max 10)"><textarea rows={4} value={groupEdit.rules.join('\n')} onChange={e => setGroupEdit({ ...groupEdit, rules: e.target.value.split('\n').slice(0, 10) })} className="w-full bg-[#0d0d0d] border border-white/12 text-white text-sm px-3 py-2" /></Field>
            <Checkbox checked={groupEdit.isActive} onChange={v => setGroupEdit({ ...groupEdit, isActive: v })} label="Visible in the app" />
          </div>
        )}
      </Modal>
    </div>
  )
}
