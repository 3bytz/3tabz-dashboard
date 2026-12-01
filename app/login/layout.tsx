import type { Metadata } from 'next'

export const metadata: Metadata = {
  title: '3TABZ Admin — Sign In',
  description: '3TABZ platform administration dashboard login page',
}

// Only the root layout may render <html> and <body>. A second pair here caused the hydration error.
export default function LoginLayout({ children }: { children: React.ReactNode }) {
  return <div className="flex-1 w-full min-h-full overflow-y-auto">{children}</div>
}
