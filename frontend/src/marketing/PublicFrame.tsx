import { Link } from 'react-router-dom'
import { usePublicBranding } from '@/api/public'
import { PlatformMark } from '@/ui/PlatformMark'

/** Header and footer for the public cooperative pages (/cooperatives, /c/<slug>). */
export function PublicFrame({ children, note }: { children: React.ReactNode; note?: string }) {
  const { data: branding } = usePublicBranding()
  const productName = branding?.name || 'CooperativeOS'
  return (
    <div className="flex min-h-screen flex-col bg-paper">
      <header className="border-b border-line bg-paper">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-5 py-3.5">
          <Link to="/" className="flex items-center gap-2.5">
            <PlatformMark size={30} />
            <span className="font-display text-[15px] font-semibold text-ink">{productName}</span>
          </Link>
          <nav className="flex items-center gap-5 text-sm">
            <Link to="/cooperatives" className="font-medium text-ink-soft hover:text-ink">
              Find a cooperative
            </Link>
            <Link to="/login" className="font-medium text-green hover:underline">
              Sign in
            </Link>
          </nav>
        </div>
      </header>
      <main className="flex-1">{children}</main>
      <footer className="border-t border-line py-6 text-center text-[12px] text-muted-2">
        {note ?? 'This page is written by the cooperative.'} Run on{' '}
        <Link to="/" className="hover:underline">{productName}</Link>.
      </footer>
    </div>
  )
}
