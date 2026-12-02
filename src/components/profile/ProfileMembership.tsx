'use client';

import { useEffect, useRef, useState, type CSSProperties, type PointerEvent, type ReactNode, type RefObject } from 'react';
import { useTranslations } from 'next-intl';
import { animate, stagger } from 'animejs';
import {
  Share2, Download, Crown, Percent, Star, Lock, CalendarCheck, Users, Umbrella, Trophy, Tag,
  Sparkles, ArrowRight, Copy, Check, AlertTriangle, Wallet, Coins, CalendarDays,
} from 'lucide-react';
import { CardCanvas, type CardLayout, type CardColors } from '@/components/CardDesigner';
import { MEMBERSHIP_MONTHLY } from '@/lib/pricing';
import '@/styles/profile-membership.css';

export interface MembershipStatus {
  tier: string;
  active: boolean;
  expired: boolean;
  duration: string | null;
  started_at: string | null;
  expires_at: string | null;
  days_remaining: number | null;
  expiry_warning: boolean;
}

export interface Ally {
  id: number;
  name: string;
  logo_url: string | null;
  discount_percent: number;
  discount_code: string | null;
  min_tier: string;
  has_access: boolean;
}

export const TIER_STYLE: Record<string, { color: string; glow: string; deep: string }> = {
  free:   { color: '#A89080', glow: '#C9B5A5', deep: '#2a2420' },
  member: { color: '#A89080', glow: '#C9B5A5', deep: '#2a2420' },
  bronze: { color: '#CD7F32', glow: '#E8A25F', deep: '#2b1a0e' },
  silver: { color: '#B9BABE', glow: '#E4E6EA', deep: '#1c1f24' },
  gold:   { color: '#D4AF37', glow: '#F3D36B', deep: '#2a210a' },
  vip:    { color: '#D4A574', glow: '#F0C9A0', deep: '#2b1d14' },
};

type BenefitId = 'discount' | 'priority' | 'exclusive' | 'planner' | 'transferable' | 'awning' | 'sports' | 'allies';

const BENEFIT_ICON: Record<BenefitId, typeof Percent> = {
  discount: Percent, priority: Star, exclusive: Lock, planner: CalendarCheck,
  transferable: Users, awning: Umbrella, sports: Trophy, allies: Tag,
};

const ALL_BENEFITS: BenefitId[] = ['discount', 'priority', 'exclusive', 'planner', 'transferable', 'awning', 'sports', 'allies'];

/** Benefits per tier, matching the membership page (each tier includes the one below). */
const TIER_BENEFITS: Record<string, BenefitId[]> = {
  bronze: ['discount', 'priority', 'exclusive', 'planner', 'transferable'],
  silver: ['discount', 'priority', 'exclusive', 'planner', 'transferable', 'awning'],
  gold:   ALL_BENEFITS,
  vip:    ALL_BENEFITS,
};

/** Lowest tier that includes a benefit, shown on locked tiles. */
const BENEFIT_MIN_TIER: Record<BenefitId, string> = {
  discount: 'bronze', priority: 'bronze', exclusive: 'bronze', planner: 'bronze', transferable: 'bronze',
  awning: 'silver', sports: 'gold', allies: 'gold',
};

const PLAN_TIERS = ['bronze', 'silver', 'gold'] as const;

function prefersReducedMotion() {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** Animates children with `[data-reveal]` once the container scrolls into view. */
function useReveal(ref: RefObject<HTMLElement | null>, deps: unknown[]) {
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const items = Array.from(el.querySelectorAll<HTMLElement>('[data-reveal]'));
    if (!items.length) return;
    if (prefersReducedMotion()) { items.forEach(i => { i.style.opacity = '1'; }); return; }
    items.forEach(i => { i.style.opacity = '0'; });
    const io = new IntersectionObserver(entries => {
      if (!entries.some(e => e.isIntersecting)) return;
      io.disconnect();
      animate(items, { opacity: [0, 1], translateY: [22, 0], delay: stagger(60), duration: 700, ease: 'outExpo' });
    }, { threshold: 0.15 });
    io.observe(el);
    return () => io.disconnect();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
}

/* ── Card with 3D tilt and holographic sheen ───────────────────── */

/** The Studio card layout is designed at this width; smaller screens scale the whole card down. */
const CARD_BASE_WIDTH = 460;
const CARD_RATIO = 1.586;

function TiltCard({ children, tierColor, locked }: { children: ReactNode; tierColor: string; locked: boolean }) {
  const wrap = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => {
      setScale(Math.min(1, entry.contentRect.width / CARD_BASE_WIDTH));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    const el = wrap.current;
    if (!el || prefersReducedMotion() || e.pointerType === 'touch') return;
    const r = el.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width;
    const y = (e.clientY - r.top) / r.height;
    el.style.setProperty('--rx', `${(0.5 - y) * 14}deg`);
    el.style.setProperty('--ry', `${(x - 0.5) * 18}deg`);
    el.style.setProperty('--mx', `${x * 100}%`);
    el.style.setProperty('--my', `${y * 100}%`);
  };
  const onLeave = () => {
    const el = wrap.current;
    if (!el) return;
    el.style.setProperty('--rx', '0deg');
    el.style.setProperty('--ry', '0deg');
    el.style.setProperty('--mx', '50%');
    el.style.setProperty('--my', '30%');
  };
  return (
    <div
      ref={wrap}
      className={`pm-tilt${locked ? ' pm-tilt--locked' : ''}`}
      style={{ '--tier': tierColor } as CSSProperties}
      onPointerMove={onMove}
      onPointerLeave={onLeave}
    >
      <div className="pm-tilt-inner" style={{ height: (CARD_BASE_WIDTH / CARD_RATIO) * scale }}>
        <div className="pm-card-scale" style={{ width: CARD_BASE_WIDTH, transform: `scale(${scale})` }}>
          {children}
        </div>
        <div className="pm-sheen" aria-hidden />
      </div>
      <div className="pm-card-shadow" aria-hidden />
    </div>
  );
}

/* ── Period ring: days left out of the membership period ───────── */

function PeriodRing({ status, color }: { status: MembershipStatus; color: string }) {
  const t = useTranslations('profile.membership');
  const ringRef = useRef<SVGCircleElement>(null);
  const R = 52;
  const C = 2 * Math.PI * R;

  const start = status.started_at ? new Date(status.started_at).getTime() : null;
  const end = status.expires_at ? new Date(status.expires_at).getTime() : null;
  const total = start && end && end > start ? end - start : null;
  const left = end ? Math.max(0, end - Date.now()) : null;
  const fraction = total && left !== null ? Math.min(1, left / total) : status.active ? 1 : 0;

  useEffect(() => {
    const c = ringRef.current;
    if (!c) return;
    const target = C * (1 - fraction);
    if (prefersReducedMotion()) { c.style.strokeDashoffset = String(target); return; }
    c.style.strokeDashoffset = String(C);
    animate(c, { strokeDashoffset: [C, target], duration: 1600, delay: 300, ease: 'outExpo' });
  }, [C, fraction]);

  const days = status.days_remaining;
  return (
    <div className="pm-ring" role="img" aria-label={days !== null ? t('daysLeft', { days }) : t('noExpiry')}>
      <svg viewBox="0 0 128 128" width="128" height="128">
        <circle cx="64" cy="64" r={R} className="pm-ring-track" />
        <circle
          ref={ringRef} cx="64" cy="64" r={R} className="pm-ring-fill"
          stroke={color} strokeDasharray={C} strokeDashoffset={C}
        />
      </svg>
      <div className="pm-ring-label">
        {days !== null ? (
          <>
            <span className="pm-ring-num">{days}</span>
            <span className="pm-ring-unit">{t('days')}</span>
          </>
        ) : (
          <span className="pm-ring-unit">{status.active ? '∞' : '—'}</span>
        )}
      </div>
    </div>
  );
}

/* ── Hero: card + status ───────────────────────────────────────── */

export function MembershipHero(props: {
  status: MembershipStatus;
  tierLabel: string;
  cardLayout: CardLayout;
  cardColors: CardColors;
  cardRef: RefObject<HTMLDivElement | null>;
  userName: string;
  userImageUrl?: string;
  memberSince: number;
  memberId: string;
  profileUrl?: string;
  dollarBalance: number;
  walletPoints: number;
  onShare: () => void;
  onDownload: () => void;
}) {
  const t = useTranslations('profile.membership');
  const { status } = props;
  const tierKey = status.active ? status.tier : 'free';
  const style = TIER_STYLE[status.tier] ?? TIER_STYLE.free;
  const heroRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const el = heroRef.current;
    if (!el || prefersReducedMotion()) return;
    const parts = el.querySelectorAll<HTMLElement>('[data-hero]');
    animate(parts, { opacity: [0, 1], translateY: [28, 0], delay: stagger(90, { start: 150 }), duration: 900, ease: 'outExpo' });
  }, []);

  const state: 'active' | 'expiring' | 'expired' | 'none' =
    status.active ? (status.expiry_warning ? 'expiring' : 'active') : status.expired ? 'expired' : 'none';

  const fmt = (iso: string | null) => iso
    ? new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })
    : '—';

  const cta =
    state === 'none' ? { href: '/membership#benefits', label: t('ctaJoin') }
    : state === 'expired' || state === 'expiring' ? { href: '/membership#benefits', label: t('ctaRenew') }
    : tierKey !== 'gold' && tierKey !== 'vip' ? { href: '/membership#benefits', label: t('ctaUpgrade') }
    : null;

  return (
    <section
      ref={heroRef}
      className={`pm-hero pm-hero--${state} tour-member-card`}
      style={{ '--tier': style.color, '--tier-glow': style.glow, '--tier-deep': style.deep } as CSSProperties}
    >
      <div className="pm-aurora" aria-hidden />
      <div className="pm-grain" aria-hidden />

      <div className="pm-hero-grid">
        <div className="pm-card-col" data-hero>
          <TiltCard tierColor={style.color} locked={!status.active}>
            <CardCanvas
              layout={props.cardLayout}
              colors={props.cardColors}
              cardRef={props.cardRef}
              readonly
              userName={props.userName}
              userImageUrl={props.userImageUrl}
              tierLabel={props.tierLabel}
              memberSince={props.memberSince}
              memberId={props.memberId}
              profileUrl={props.profileUrl}
              style={{ width: '100%', maxWidth: 'none', borderRadius: 22, boxShadow: 'none' }}
            />
          </TiltCard>
          <div className="pm-card-actions">
            <button type="button" className="pm-ghost-btn" onClick={props.onShare}><Share2 size={15} /> {t('share')}</button>
            <button type="button" className="pm-ghost-btn" onClick={props.onDownload}><Download size={15} /> {t('save')}</button>
          </div>
        </div>

        <div className="pm-status-col">
          <p className="pm-eyebrow" data-hero><Crown size={13} /> {t('eyebrow')}</p>
          <h2 className="pm-tier-name" data-hero>{state === 'none' ? t('noMembership') : props.tierLabel}</h2>
          <div data-hero>
            <span className={`pm-pill pm-pill--${state}`}>
              {state === 'expiring' || state === 'expired' ? <AlertTriangle size={12} /> : <Sparkles size={12} />}
              {t(`state.${state}`)}
            </span>
          </div>

          {state === 'none' ? (
            <p className="pm-lede" data-hero>{t('noneLede')}</p>
          ) : (
            <div className="pm-period" data-hero>
              <PeriodRing status={status} color={state === 'expired' ? '#8a7a70' : style.color} />
              <dl className="pm-period-dates">
                <div><dt>{t('since')}</dt><dd>{fmt(status.started_at)}</dd></div>
                <div><dt>{state === 'expired' ? t('expiredOn') : t('until')}</dt><dd>{status.expires_at ? fmt(status.expires_at) : t('noExpiry')}</dd></div>
                {status.duration && <div><dt>{t('plan')}</dt><dd>{t(`duration.${status.duration}` as 'duration.anual')}</dd></div>}
              </dl>
            </div>
          )}

          <div className="pm-stats tour-wallet" data-hero>
            <div className="pm-stat">
              <Wallet size={15} />
              <span className="pm-stat-val">${props.dollarBalance.toFixed(2)}</span>
              <span className="pm-stat-lbl">{t('balance')}</span>
            </div>
            <div className="pm-stat">
              <Coins size={15} />
              <span className="pm-stat-val">{props.walletPoints.toLocaleString()}</span>
              <span className="pm-stat-lbl">{t('points')}</span>
            </div>
            <div className="pm-stat">
              <CalendarDays size={15} />
              <span className="pm-stat-val">{props.memberSince}</span>
              <span className="pm-stat-lbl">{t('memberSince')}</span>
            </div>
          </div>

          {cta && (
            <a href={cta.href} className="pm-cta" data-hero>
              <span>{cta.label}</span>
              <ArrowRight size={16} />
            </a>
          )}
        </div>
      </div>
    </section>
  );
}

/* ── Benefits grid ─────────────────────────────────────────────── */

export function MembershipBenefits({ status, ptsPerDollar }: { status: MembershipStatus; ptsPerDollar: number }) {
  const t = useTranslations('profile.membership');
  const ref = useRef<HTMLElement>(null);
  const activeTier = status.active ? status.tier : 'free';
  const unlocked = new Set(TIER_BENEFITS[activeTier] ?? []);
  const color = (TIER_STYLE[activeTier] ?? TIER_STYLE.free).color;
  useReveal(ref, [activeTier]);

  return (
    <section ref={ref} className="pm-section" style={{ '--tier': color } as CSSProperties}>
      <header className="pm-section-head" data-reveal>
        <div>
          <p className="pm-kicker">{t('benefitsKicker')}</p>
          <h3 className="pm-section-title">
            {unlocked.size ? t('benefitsTitle', { count: unlocked.size }) : t('benefitsTitleLocked')}
          </h3>
        </div>
        <a href="/membership#benefits" className="pm-link">{t('seeAll')} <ArrowRight size={14} /></a>
      </header>

      <div className="pm-benefit-grid">
        {ALL_BENEFITS.map(id => {
          const Icon = BENEFIT_ICON[id];
          const on = unlocked.has(id);
          return (
            <div key={id} className={`pm-benefit${on ? '' : ' pm-benefit--locked'}`} data-reveal>
              <div className="pm-benefit-icon">{on ? <Icon size={18} /> : <Lock size={16} />}</div>
              <p className="pm-benefit-title">{t(`benefit.${id}.title`)}</p>
              <p className="pm-benefit-detail">
                {on ? t(`benefit.${id}.detail`) : t('unlocksWith', { tier: t(`tier.${BENEFIT_MIN_TIER[id]}` as 'tier.bronze') })}
              </p>
            </div>
          );
        })}
      </div>

      <p className="pm-points-note" data-reveal><Coins size={14} /> {t('pointsNote', { pts: ptsPerDollar })}</p>
    </section>
  );
}

/* ── Partner brands ────────────────────────────────────────────── */

export function MembershipAllies({ allies }: { allies: Ally[] }) {
  const t = useTranslations('profile.membership');
  const ref = useRef<HTMLElement>(null);
  const [copied, setCopied] = useState<number | null>(null);
  useReveal(ref, [allies.length]);
  if (!allies.length) return null;
  const open = allies.filter(a => a.has_access).length;

  const copy = async (a: Ally) => {
    if (!a.discount_code) return;
    try { await navigator.clipboard.writeText(a.discount_code); } catch { return; }
    setCopied(a.id);
    setTimeout(() => setCopied(c => (c === a.id ? null : c)), 1600);
  };

  return (
    <section ref={ref} className="pm-section">
      <header className="pm-section-head" data-reveal>
        <div>
          <p className="pm-kicker">{t('alliesKicker')}</p>
          <h3 className="pm-section-title">{t('alliesTitle', { open, total: allies.length })}</h3>
        </div>
        <a href="/membership#partners" className="pm-link">{t('seeAll')} <ArrowRight size={14} /></a>
      </header>
      <div className="pm-ally-rail">
        {allies.map(a => {
          const c = (TIER_STYLE[a.min_tier] ?? TIER_STYLE.bronze).color;
          return (
            <div key={a.id} className={`pm-ally${a.has_access ? '' : ' pm-ally--locked'}`} style={{ '--tier': c } as CSSProperties} data-reveal>
              <div className="pm-ally-top">
                {a.logo_url
                  // eslint-disable-next-line @next/next/no-img-element
                  ? <img src={a.logo_url} alt="" className="pm-ally-logo" />
                  : <div className="pm-ally-logo pm-ally-logo--text">{a.name.slice(0, 2)}</div>}
                <span className="pm-ally-pct">{a.discount_percent}%</span>
              </div>
              <p className="pm-ally-name">{a.name}</p>
              {a.has_access && a.discount_code ? (
                <button type="button" className="pm-ally-code" onClick={() => copy(a)}>
                  <span>{a.discount_code}</span>
                  {copied === a.id ? <Check size={14} /> : <Copy size={14} />}
                </button>
              ) : (
                <p className="pm-ally-lock"><Lock size={12} /> {t('unlocksWith', { tier: t(`tier.${a.min_tier}` as 'tier.bronze') })}</p>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}

/* ── Plans teaser for non-members ──────────────────────────────── */

export function MembershipPlans() {
  const t = useTranslations('profile.membership');
  const ref = useRef<HTMLElement>(null);
  useReveal(ref, []);
  return (
    <section ref={ref} className="pm-section pm-plans">
      <header className="pm-section-head" data-reveal>
        <div>
          <p className="pm-kicker">{t('plansKicker')}</p>
          <h3 className="pm-section-title">{t('plansTitle')}</h3>
        </div>
      </header>
      <div className="pm-plan-grid">
        {PLAN_TIERS.map(tier => {
          const s = TIER_STYLE[tier];
          return (
            <a key={tier} href="/membership#benefits" className={`pm-plan pm-plan--${tier}`} style={{ '--tier': s.color, '--tier-deep': s.deep } as CSSProperties} data-reveal>
              <span className="pm-plan-name">{t(`tier.${tier}`)}</span>
              <span className="pm-plan-price">${MEMBERSHIP_MONTHLY[`membership-${tier}`]}<small>{t('perMonth')}</small></span>
              <span className="pm-plan-count">{t('plansBenefits', { count: TIER_BENEFITS[tier].length })}</span>
              <ArrowRight size={16} className="pm-plan-arrow" />
            </a>
          );
        })}
      </div>
    </section>
  );
}
