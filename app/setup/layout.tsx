import type { Metadata } from 'next'

export const metadata: Metadata = {
  title: '3TABZ Admin — Account Setup',
  description: 'Set up your 3TABZ admin account',
}

export default function SetupLayout({ children }: { children: React.ReactNode }) {
  return <div className="flex-1 w-full min-h-full overflow-y-auto">{children}</div>
}
