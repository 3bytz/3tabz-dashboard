'use client'
import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { Card, SectionHeader, StatCard, Table, Td, Tr, Button } from '@/components/ui'
import { ErrorBanner, Loading } from '@/components/ui/Form'
import { api, type GrowthOverview, type VoucherStats } from '@/lib/api'

export default function GrowthPage() {
  const [data, setData] = useState<GrowthOverview | null>(null)
  const [vouchers, setVouchers] = useState<VoucherStats | null>(null)
  const [err, setErr] = useState('')
  const [loading, setLoading] = useState(true)

  const load = useCallback(async () => {
    setLoading(true)
    setErr('')
    try {
      const [g, v] = await Promise.all([api.getGrowthOverview(), api.getVoucherStats()])
      setData(g)
      setVouchers(v)
    } catch (e: any) {
      setErr(e?.message ?? 'Could not load growth data')
    } finally {
      setLoading(false)
    }
  }, [])
  useEffect(() => { load() }, [load])

  if (loading) return <Loading />
  return (
    <div className="max-w-[1100px] space-y-6">
      <SectionHeader title="Growth" sub="Acquisition, activation and conversion at a glance. Pair with the Vouchers and Campaigns pages to see what's working." />
      {err && <ErrorBanner message={err} onRetry={load} />}
      {data && (
        <>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-px">
            <StatCard label="Total users" value={data.totalUsers.toLocaleString()} />
            <StatCard label="Sign-ups · 30d" value={data.signups30d.toLocaleString()} />
            <StatCard label="Active · 7d" value={data.active7d.toLocaleString()} sub={data.totalUsers ? `${Math.round((data.active7d / data.totalUsers) * 100)}% of all users` : undefined} />
            <StatCard label="Paying now" value={data.payingNow.toLocaleString()} accent sub={`${data.paidConversionPct}% of users`} />
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-px">
            <StatCard label="Pro now (all)" value={data.proNow.toLocaleString()} />
            <StatCard label="Comped / voucher Pro" value={data.compedNow.toLocaleString()} sub="Future paying users if they love it" />
            <StatCard label="Subs ended · 30d" value={data.churnedSubs30d.toLocaleString()} sub="Win back with a Lapsed Pro campaign" />
            <StatCard label="Voucher redemptions" value={(vouchers?.totalRedemptions ?? 0).toLocaleString()} />
          </div>
          <div className="grid md:grid-cols-2 gap-4">
            <Card>
              <h3 className="text-sm font-semibold text-white mb-3">Where new users came from (30 days)</h3>
              {data.signupsBySource30d.length === 0 ? <p className="text-sm text-[#6b6b6b]">No sign-ups yet.</p> : (
                <Table headers={['Source / campaign', 'Sign-ups']}>
                  {data.signupsBySource30d.map(s => <Tr key={s.source}><Td className="text-white">{s.source}</Td><Td>{s.signups}</Td></Tr>)}
                </Table>
              )}
              <p className="text-xs text-[#6b6b6b] mt-3">Tag every voucher with a campaign (e.g. reddit-chronicillness-dec26) so its sign-ups show here.</p>
            </Card>
            <Card>
              <h3 className="text-sm font-semibold text-white mb-3">Next actions</h3>
              <ul className="space-y-2 text-sm text-[#d4d4d4] list-disc pl-5">
                <li>Approve new <Link className="text-accent" href="/reviews">reviews</Link> — testimonials lift conversion on the website and paywall.</li>
                <li>Send a <Link className="text-accent" href="/campaigns">“Come back”</Link> email to people with no working device linked.</li>
                <li>Create a single-use <Link className="text-accent" href="/vouchers">voucher batch</Link> for people in support groups who can&apos;t afford Pro.</li>
                <li>Check the <Link className="text-accent" href="/community">community</Link> queue daily; reply to crisis posts first.</li>
              </ul>
              <div className="mt-4 flex gap-2"><Link href="/vouchers"><Button size="sm">Vouchers</Button></Link><Link href="/campaigns"><Button size="sm" variant="secondary">Campaigns</Button></Link></div>
            </Card>
          </div>
        </>
      )}
    </div>
  )
}
