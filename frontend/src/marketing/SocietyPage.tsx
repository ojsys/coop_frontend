import { useEffect } from 'react'
import { Link, useParams } from 'react-router-dom'
import { usePublicBranding } from '@/api/public'
import { usePublicSociety, type PublicSocietyProfile } from '@/api/signup'
import { PlatformMark } from '@/ui/PlatformMark'
import { Icon } from '@/ui/Icon'
import { num } from '@/lib/format'

/**
 * A society's public page, /c/<slug>: what someone thinking of joining reads
 * first. Everything on it is written by the society's officers (console →
 * Settings → Public page); the server leaves out anything private and answers
 * 404 for a society whose page is hidden.
 *
 * Text is rendered as text, never HTML: a blank line starts a paragraph.
 */
export function SocietyPage() {
  const { slug } = useParams<{ slug: string }>()
  const { data: society, isLoading, isError } = usePublicSociety(slug)

  useEffect(() => {
    if (society) document.title = society.name
  }, [society])

  if (isLoading) {
    return (
      <Frame>
        <div className="mx-auto max-w-5xl px-5 py-16">
          <div className="h-8 w-64 animate-pulse rounded bg-sand-deep" />
          <div className="mt-4 h-4 w-96 max-w-full animate-pulse rounded bg-sand-deep" />
        </div>
      </Frame>
    )
  }

  if (isError || !society) {
    return (
      <Frame>
        <div className="mx-auto max-w-xl px-5 py-20 text-center">
          <Icon name="travel_explore" size={40} className="text-muted-2" />
          <h1 className="mt-4 font-display text-2xl font-semibold text-ink">
            We couldn’t find that cooperative
          </h1>
          <p className="mt-2 text-[15px] text-ink-soft">
            The link may be mistyped, or the society has chosen not to have a
            public page. You can still search for it by name.
          </p>
          <Link
            to="/signup"
            className="mt-6 inline-flex items-center gap-2 rounded-lg bg-green px-4 py-2.5 text-sm font-semibold text-paper hover:bg-green-hover"
          >
            <Icon name="search" size={18} />
            Find a cooperative
          </Link>
        </div>
      </Frame>
    )
  }

  return (
    <Frame>
      <Hero society={society} />
      <div className="mx-auto grid max-w-5xl gap-6 px-5 py-10 lg:grid-cols-[1fr_320px]">
        <div className="space-y-6">
          <Section icon="info" title={`About ${society.name}`} text={society.about}
            empty="The society hasn’t written about itself yet." />
          <Section icon="how_to_reg" title="Who can join" text={society.eligibility}
            empty="Ask the society what it takes to become a member." />
          {society.member_benefits.trim() && (
            <Section icon="volunteer_activism" title="What members get" text={society.member_benefits} />
          )}
          <Products society={society} />
        </div>
        <aside className="space-y-4">
          <JoinCard society={society} />
          <Facts society={society} />
          <Contact society={society} />
        </aside>
      </div>
    </Frame>
  )
}

function joinHref(society: PublicSocietyProfile) {
  return `/signup?society=${encodeURIComponent(society.slug)}`
}

function Frame({ children }: { children: React.ReactNode }) {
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
          <Link to="/login" className="text-sm font-medium text-green hover:underline">
            Sign in
          </Link>
        </div>
      </header>
      <main className="flex-1">{children}</main>
      <footer className="border-t border-line py-6 text-center text-[12px] text-muted-2">
        This page is written by the cooperative. Run on{' '}
        <Link to="/" className="hover:underline">{productName}</Link>.
      </footer>
    </div>
  )
}

/** White or ink text, whichever reads on the society's colour. */
function readableOn(hex: string): 'light' | 'dark' {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim())
  if (!m) return 'light'
  const n = parseInt(m[1], 16)
  const channel = (c: number) => {
    const v = c / 255
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
  }
  const lum = 0.2126 * channel((n >> 16) & 255) + 0.7152 * channel((n >> 8) & 255) + 0.0722 * channel(n & 255)
  return lum > 0.4 ? 'dark' : 'light'
}

function Hero({ society }: { society: PublicSocietyProfile }) {
  const color = society.brand_color || '#0b4f3a'
  const light = readableOn(color) === 'light'
  const where = [society.lga, society.state].filter(Boolean).join(', ')
  const chips = [
    society.coop_type && { icon: 'category', text: society.coop_type },
    where && { icon: 'location_on', text: where },
    society.founded_year && { icon: 'history', text: `Since ${society.founded_year}` },
  ].filter(Boolean) as { icon: string; text: string }[]

  return (
    <section style={{ background: color }} className={light ? 'text-paper' : 'text-ink'}>
      <div className="mx-auto flex max-w-5xl flex-col gap-6 px-5 py-10 sm:flex-row sm:items-center sm:py-14">
        <div className="flex size-20 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-paper shadow-soft sm:size-24">
          {society.logo ? (
            <img src={society.logo} alt={`${society.name} logo`} className="size-full object-contain p-2" />
          ) : (
            <span className="font-display text-3xl font-semibold" style={{ color }}>
              {society.name.trim().charAt(0).toUpperCase()}
            </span>
          )}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="font-display text-3xl font-semibold leading-tight tracking-tight sm:text-4xl">
              {society.name}
            </h1>
            {society.verified && (
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[12px] font-semibold ${
                  light ? 'bg-paper/15 text-paper' : 'bg-ink/10 text-ink'
                }`}
                title="The platform has checked this society’s registration and officers’ identity."
              >
                <Icon name="verified" size={15} />
                Verified
              </span>
            )}
          </div>
          {society.tagline && (
            <p className={`mt-2 max-w-2xl text-[16px] leading-relaxed ${light ? 'text-paper/85' : 'text-ink-soft'}`}>
              {society.tagline}
            </p>
          )}
          {chips.length > 0 && (
            <div className="mt-4 flex flex-wrap gap-2">
              {chips.map((c) => (
                <span
                  key={c.icon}
                  className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[13px] capitalize ${
                    light ? 'bg-paper/12 text-paper/90' : 'bg-ink/8 text-ink-soft'
                  }`}
                >
                  <Icon name={c.icon} size={15} />
                  {c.text}
                </span>
              ))}
            </div>
          )}
        </div>
        <Link
          to={joinHref(society)}
          className="inline-flex shrink-0 items-center justify-center gap-2 self-start rounded-lg bg-gold px-5 py-3 text-[15px] font-semibold text-ink shadow-soft hover:brightness-105 sm:self-center"
        >
          <Icon name="group_add" size={19} />
          Ask to join
        </Link>
      </div>
    </section>
  )
}

function Prose({ text }: { text: string }) {
  return (
    <div className="space-y-3 text-[15px] leading-relaxed text-ink-soft">
      {text.split(/\n\s*\n/).map((para, i) => (
        <p key={i} className="whitespace-pre-line">{para.trim()}</p>
      ))}
    </div>
  )
}

function Section({ icon, title, text, empty }: { icon: string; title: string; text: string; empty?: string }) {
  return (
    <section className="rounded-card border border-line bg-card p-6 shadow-soft">
      <h2 className="mb-3 flex items-center gap-2 font-display text-lg font-semibold text-ink">
        <Icon name={icon} size={20} className="text-green" />
        {title}
      </h2>
      {text.trim() ? <Prose text={text} /> : <p className="text-[14px] text-muted">{empty}</p>}
    </section>
  )
}

function Products({ society }: { society: PublicSocietyProfile }) {
  const p = society.products
  if (!p || (p.loans.length === 0 && p.savings.length === 0)) return null
  return (
    <section className="rounded-card border border-line bg-card p-6 shadow-soft">
      <h2 className="mb-4 flex items-center gap-2 font-display text-lg font-semibold text-ink">
        <Icon name="savings" size={20} className="text-green" />
        What the society offers
      </h2>
      <div className="grid gap-4 sm:grid-cols-2">
        {p.savings.length > 0 && (
          <div>
            <div className="mb-2 text-[12px] font-semibold uppercase tracking-wide text-muted">Savings</div>
            <ul className="space-y-2">
              {p.savings.map((s) => (
                <li key={s.name} className="rounded-lg border border-line bg-paper px-3.5 py-2.5">
                  <div className="text-[14px] font-medium text-ink">{s.name}</div>
                  {s.description && <div className="text-[13px] text-muted">{s.description}</div>}
                </li>
              ))}
            </ul>
          </div>
        )}
        {p.loans.length > 0 && (
          <div>
            <div className="mb-2 text-[12px] font-semibold uppercase tracking-wide text-muted">Loans for members</div>
            <ul className="space-y-2">
              {p.loans.map((l) => (
                <li key={l.name} className="rounded-lg border border-line bg-paper px-3.5 py-2.5">
                  <div className="text-[14px] font-medium text-ink">{l.name}</div>
                  <div className="text-[13px] text-muted">
                    {Number(l.interest_rate) > 0 ? `${Number(l.interest_rate)}% flat` : 'No interest'}
                    {' · '}up to {l.max_term_months} month{l.max_term_months === 1 ? '' : 's'}
                  </div>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </section>
  )
}

function JoinCard({ society }: { society: PublicSocietyProfile }) {
  return (
    <div className="rounded-card border border-green/20 bg-green-50 p-5">
      <div className="font-display text-[16px] font-semibold text-ink">Want to join?</div>
      <p className="mt-1 text-[13px] leading-relaxed text-ink-soft">
        Send a request with your name and phone number. An officer of the
        society reviews it and lets you know.
      </p>
      <Link
        to={joinHref(society)}
        className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-green px-4 py-2.5 text-sm font-semibold text-paper hover:bg-green-hover"
      >
        <Icon name="group_add" size={18} />
        Ask to join
      </Link>
    </div>
  )
}

function Facts({ society }: { society: PublicSocietyProfile }) {
  const rows = [
    society.member_count != null && { label: 'Members', value: num(society.member_count) },
    society.founded_year && { label: 'Founded', value: String(society.founded_year) },
    society.coop_type && { label: 'Type', value: society.coop_type },
    society.registration_no && { label: 'Registration no.', value: society.registration_no },
    (society.state || society.lga) && {
      label: 'Location',
      value: [society.lga, society.state].filter(Boolean).join(', '),
    },
  ].filter(Boolean) as { label: string; value: string }[]
  if (rows.length === 0) return null
  return (
    <div className="rounded-card border border-line bg-card p-5 shadow-soft">
      <div className="mb-2 font-display text-[15px] font-semibold text-ink">At a glance</div>
      <dl className="divide-y divide-line/70">
        {rows.map((r) => (
          <div key={r.label} className="flex justify-between gap-3 py-2 text-[13px]">
            <dt className="text-muted">{r.label}</dt>
            <dd className="text-right font-medium capitalize text-ink">{r.value}</dd>
          </div>
        ))}
      </dl>
    </div>
  )
}

function Contact({ society }: { society: PublicSocietyProfile }) {
  const items = [
    society.contact_phone && { icon: 'call', text: society.contact_phone, href: `tel:${society.contact_phone.replace(/\s+/g, '')}` },
    society.contact_email && { icon: 'mail', text: society.contact_email, href: `mailto:${society.contact_email}` },
    society.website && { icon: 'language', text: society.website.replace(/^https?:\/\//, '').replace(/\/$/, ''), href: society.website },
    society.contact_address && { icon: 'location_on', text: society.contact_address },
  ].filter(Boolean) as { icon: string; text: string; href?: string }[]
  if (items.length === 0) return null
  return (
    <div className="rounded-card border border-line bg-card p-5 shadow-soft">
      <div className="mb-2 font-display text-[15px] font-semibold text-ink">Contact</div>
      <ul className="space-y-2.5">
        {items.map((i) => (
          <li key={i.icon} className="flex items-start gap-2.5 text-[13px]">
            <Icon name={i.icon} size={17} className="mt-0.5 shrink-0 text-muted-2" />
            {i.href ? (
              <a
                href={i.href}
                className="min-w-0 break-words text-green hover:underline"
                {...(i.icon === 'language' ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
              >
                {i.text}
              </a>
            ) : (
              <span className="min-w-0 break-words text-ink-soft">{i.text}</span>
            )}
          </li>
        ))}
      </ul>
    </div>
  )
}
