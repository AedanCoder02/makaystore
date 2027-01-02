'use client';

import { useEffect, useRef, useState } from 'react';
import { useUser, UserButton } from '@clerk/nextjs';
import { useTranslations } from 'next-intl';
import { Edit3, Check, X, HelpCircle } from 'lucide-react';
import { useTutorialStore } from '@/stores/tutorialStore';
import { useTutorialOverlay } from '@/hooks/useTutorialOverlay';
import { animate } from 'animejs';
import {
  CardLayout, CardColors,
  DEFAULT_CARD_LAYOUT, DEFAULT_CARD_COLORS, mergeLayout,
} from '@/components/CardDesigner';
import {
  MembershipHero, MembershipBenefits, MembershipAllies, MembershipPlans, TIER_STYLE,
  type MembershipStatus, type Ally,
} from '@/components/profile/ProfileMembership';
import '@/styles/profile.css';

interface WalletTransaction {
  id: number;
  type: 'earn' | 'spend' | 'admin_credit';
  points: number;
  description: string;
  created_at: string;
}

interface CreditLine {
  id: number;
  principal: number;
  interest_rate: number;
  issued_at: string;
  due_date: string;
  status: 'active' | 'paid' | 'overdue';
  notes: string | null;
  days_elapsed: number;
  accumulated_interest: number;
  total_owed: number;
}

interface UserProfile {
  bio: string;
  wallet_balance: string;
  wallet_points: number;
  membership_tier: string;
  discount_override: number | null;
}

interface OrderSummary {
  id: string;
  total: number;
  status: string;
  created_at: string;
  items: Array<{ title: string; quantity: number }>;
}

const NO_STATUS: MembershipStatus = {
  tier: 'free', active: false, expired: false, duration: null,
  started_at: null, expires_at: null, days_remaining: null, expiry_warning: false,
};

export default function ClientProfile() {
  const { user, isLoaded } = useUser();
  const tp = useTranslations('profile');
  const tm = useTranslations('profile.membership');
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [fetchError, setFetchError] = useState(false);
  const [cardLayout, setCardLayout] = useState<CardLayout>(DEFAULT_CARD_LAYOUT);
  const [cardColors, setCardColors] = useState<CardColors>(DEFAULT_CARD_COLORS);
  const [editingBio, setEditingBio] = useState(false);
  const [bioInput, setBioInput] = useState('');
  const [saving, setSaving] = useState(false);
  const [orders, setOrders] = useState<OrderSummary[]>([]);

  // Wallet state
  const [walletPoints, setWalletPoints] = useState(0);
  const [dollarBalance, setDollarBalance] = useState(0);
  const [ptsDollar, setPtsDollar] = useState(10);
  const [walletTx, setWalletTx] = useState<WalletTransaction[]>([]);
  const [creditLines, setCreditLines] = useState<CreditLine[]>([]);

  const [membership, setMembership] = useState<MembershipStatus>(NO_STATUS);
  const [allies, setAllies] = useState<Ally[]>([]);

  const cardRef = useRef<HTMLDivElement>(null);
  const heroRef = useRef<HTMLDivElement>(null);

  const profileUrl = typeof window !== 'undefined'
    ? `${window.location.origin}/member/${user?.id}`
    : '';

  const tutorialStore = useTutorialStore();
  const tutorialUI = useTutorialOverlay('profile-tour');

  useEffect(() => {
    if (!isLoaded || !user) return;
    Promise.all([
      fetch('/api/profile').then(r => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); }),
      fetch('/api/theme').then(r => r.json()).catch(() => ({})),
      fetch('/api/orders').then(r => r.ok ? r.json() : []).catch(() => []),
      fetch('/api/wallet').then(r => r.ok ? r.json() : { points: 0, dollar_balance: 0, pts_per_dollar: 10, total_spend: 0, transactions: [], credit_lines: [] }).catch(() => ({ points: 0, dollar_balance: 0, pts_per_dollar: 10, total_spend: 0, transactions: [], credit_lines: [] })),
      fetch('/api/membership/status').then(r => r.ok ? r.json() : {}).catch(() => ({})),
      fetch('/api/allies').then(r => r.ok ? r.json() : []).catch(() => []),
    ]).then(([profileData, themeData, ordersData, walletData, membershipStatus, alliesData]: [
      UserProfile,
      Record<string, string>,
      OrderSummary[],
      { points: number; dollar_balance: number; pts_per_dollar: number; total_spend: number; transactions: WalletTransaction[]; credit_lines: CreditLine[] },
      Partial<MembershipStatus>,
      Ally[],
    ]) => {
      setProfile(profileData);
      setBioInput(profileData.bio || '');
      setOrders(Array.isArray(ordersData) ? ordersData.slice(0, 5) : []);
      setWalletPoints(walletData.points ?? 0);
      setDollarBalance(walletData.dollar_balance ?? 0);
      setPtsDollar(walletData.pts_per_dollar ?? 10);
      setCreditLines(walletData.credit_lines ?? []);
      setWalletTx(walletData.transactions ?? []);
      setMembership({ ...NO_STATUS, ...membershipStatus, tier: membershipStatus.tier ?? profileData.membership_tier ?? 'free' });
      setAllies(Array.isArray(alliesData) ? alliesData : []);
      if (themeData.card_layout) {
        try { setCardLayout(mergeLayout(JSON.parse(themeData.card_layout))); } catch {}
      }
      if (themeData.card_colors) {
        try { setCardColors(JSON.parse(themeData.card_colors)); } catch {}
      }
    }).catch(() => setFetchError(true));
  }, [isLoaded, user]);

  useEffect(() => {
    const role = user?.publicMetadata?.role as string | undefined;
    if (isLoaded && user && role === 'customer' && !tutorialStore.isCompleted('profile-tour') && !tutorialStore.currentTutorial) {
      tutorialStore.showTutorial('profile-tour');
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isLoaded, user]);

  useEffect(() => {
    if (!profile || !heroRef.current) return;
    animate(heroRef.current, {
      opacity: [0, 1],
      translateY: [24, 0],
      duration: 600,
      easing: 'easeOutQuad',
    });
  }, [profile]);

  const saveBio = async () => {
    setSaving(true);
    const res = await fetch('/api/profile', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ bio: bioInput }),
    });
    const updated = await res.json();
    setProfile(updated);
    setEditingBio(false);
    setSaving(false);
  };

  const shareCard = async () => {
    try {
      if (navigator.share) {
        await navigator.share({
          title: `${user?.firstName}'s Makay Card`,
          text: 'Check out my Makay Beach Club membership card',
          url: profileUrl,
        });
      } else {
        await navigator.clipboard.writeText(profileUrl);
        alert('Link copied to clipboard!');
      }
    } catch (e) {
      if ((e as Error)?.name !== 'AbortError') prompt('Copy your card link:', profileUrl);
    }
  };

  const downloadCard = () => {
    if (!cardRef.current) return;
    import('html2canvas').then(({ default: html2canvas }) =>
      html2canvas(cardRef.current!, {
        backgroundColor: null,
        scale: 2,
        useCORS: true,
        // The profile shows the card scaled down and tilted; capture it flat at full size.
        onclone: doc => {
          doc.querySelectorAll<HTMLElement>('.pm-card-scale, .pm-tilt-inner').forEach(el => { el.style.transform = 'none'; });
          doc.querySelectorAll<HTMLElement>('.pm-tilt, .pm-tilt-inner').forEach(el => { el.style.overflow = 'visible'; });
        },
      }).then(canvas => {
        const link = document.createElement('a');
        link.download = `makay-card-${user?.firstName?.toLowerCase() || 'member'}.png`;
        link.href = canvas.toDataURL('image/png');
        link.click();
      }),
    ).catch(e => {
      console.error('[profile] card download failed', e);
      alert('Could not save the card. Please try again.');
    });
  };

  if (fetchError) {
    return (
      <div className="profile-loading">
        <p style={{ fontFamily: 'var(--font-montserrat)', color: 'var(--makay-mauve)', textAlign: 'center', padding: '2rem' }}>
          Could not load profile. Please refresh the page.
        </p>
      </div>
    );
  }

  if (!profile || !user) {
    return (
      <div className="profile-loading">
        <div className="profile-spinner" />
      </div>
    );
  }

  const tierNames: Record<string, string> = {
    free: tm('tier.free'), member: tm('tier.free'), bronze: tm('tier.bronze'),
    silver: tm('tier.silver'), gold: tm('tier.gold'), vip: tm('tier.vip'),
    escape: tm('tier.escape'), lifestyle: tm('tier.lifestyle'), signature: tm('tier.signature'),
  };
  const tierLabel = tierNames[membership.tier] ?? tierNames.free;
  const badgeTier = membership.active ? membership.tier : 'free';
  const badgeLabel = tierNames[badgeTier] ?? tierNames.free;
  const activeCreditLine = creditLines[0] ?? null;
  const isPaidMember = membership.active;

  return (
    <main className="profile-page profile-page--member">
      <div className="profile-container" ref={heroRef}>

        {/* Header */}
        <div className="profile-header">
          <div className="profile-avatar-wrapper">
            <UserButton appearance={{ elements: { avatarBox: 'profile-clerk-avatar' } }} />
          </div>
          <div className="profile-identity">
            <h1 className="profile-name">
              {user.firstName} {user.lastName}
            </h1>
            <p className="profile-email">{user.emailAddresses[0]?.emailAddress}</p>
            <span className="profile-tier-badge" style={{ backgroundColor: (TIER_STYLE[badgeTier] ?? TIER_STYLE.free).color }}>
              {badgeLabel}
            </span>
            <button className="profile-help-btn" onClick={() => tutorialStore.showTutorial('profile-tour')} aria-label="Show tutorial" title="Help">
              <HelpCircle size={14} />
            </button>
          </div>
        </div>

        {/* ── MEMBERSHIP HERO: card, status, period, wallet ── */}
        <MembershipHero
          status={membership}
          tierLabel={tierLabel}
          cardLayout={{ ...cardLayout, qr: { ...cardLayout.qr, visible: true } }}
          cardColors={cardColors}
          cardRef={cardRef}
          userName={`${user.firstName ?? ''} ${user.lastName ?? ''}`.trim()}
          userImageUrl={user.imageUrl || undefined}
          memberSince={new Date(user.createdAt!).getFullYear()}
          memberId={user.id?.slice(-8).toUpperCase() ?? ''}
          profileUrl={profileUrl || undefined}
          dollarBalance={dollarBalance}
          walletPoints={walletPoints}
          onShare={shareCard}
          onDownload={downloadCard}
        />

        <div className="profile-body">
          <MembershipBenefits status={membership} ptsPerDollar={ptsDollar} />

          {!isPaidMember && <MembershipPlans />}

          <MembershipAllies allies={allies} />

          {/* Wallet activity and credit line */}
          {isPaidMember && (walletTx.length > 0 || activeCreditLine) && (
            <div className="profile-section">
              <p style={{ fontFamily: 'var(--font-montserrat)', fontSize: '0.7rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--makay-mauve)', margin: '0 0 0.5rem' }}>
                {tp('recentActivity')}
              </p>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
                {walletTx.slice(0, 4).map(tx => {
                  const isEarn = tx.type === 'earn' || tx.type === 'admin_credit';
                  return (
                    <div key={tx.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0.5rem 0.875rem', background: 'var(--makay-sand-cream)', borderRadius: 9, gap: '0.75rem' }}>
                      <div style={{ minWidth: 0 }}>
                        <p style={{ fontFamily: 'var(--font-montserrat)', fontSize: '0.76rem', color: 'var(--makay-dark-navy)', margin: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {tx.description || (isEarn ? tp('pointsEarned') : tp('pointsRedeemed'))}
                        </p>
                        <p style={{ fontFamily: 'var(--font-montserrat)', fontSize: '0.65rem', color: 'var(--makay-mauve)', margin: 0 }}>
                          {new Date(tx.created_at).toLocaleDateString()}
                        </p>
                      </div>
                      <span style={{ fontFamily: 'var(--font-montserrat)', fontWeight: 700, fontSize: '0.85rem', color: isEarn ? '#10b981' : '#ef4444', flexShrink: 0 }}>
                        {isEarn ? '+' : '-'}{Math.abs(tx.points)} pts
                      </span>
                    </div>
                  );
                })}
              </div>

              {/* Credit line detail (if active) */}
              {activeCreditLine && (
                <div style={{ marginTop: '0.75rem', padding: '0.875rem 1rem', background: '#0f172a0A', border: '1px solid #0f172a18', borderRadius: 10, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
                  <div>
                    <p style={{ fontFamily: 'var(--font-montserrat)', fontSize: '0.65rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--makay-mauve)', margin: '0 0 0.2rem' }}>Line of Credit</p>
                    <p style={{ fontFamily: 'var(--font-playfair-display)', fontWeight: 700, fontSize: '1.1rem', color: 'var(--makay-dark-navy)', margin: 0 }}>
                      ${activeCreditLine.principal.toFixed(2)}
                    </p>
                    <p style={{ fontFamily: 'var(--font-montserrat)', fontSize: '0.68rem', color: 'var(--makay-mauve)', margin: 0 }}>
                      {(activeCreditLine.interest_rate * 100).toFixed(1)}% APR · Due {new Date(activeCreditLine.due_date).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}
                    </p>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <p style={{ fontFamily: 'var(--font-montserrat)', fontSize: '0.65rem', color: 'var(--makay-mauve)', margin: '0 0 0.2rem' }}>
                      Interest ({activeCreditLine.days_elapsed}d)
                    </p>
                    <p style={{ fontFamily: 'var(--font-montserrat)', fontWeight: 700, fontSize: '0.88rem', color: '#D4AF37', margin: 0 }}>
                      +${activeCreditLine.accumulated_interest.toFixed(2)}
                    </p>
                    {activeCreditLine.accumulated_interest > 0 && (
                      <p style={{ fontFamily: 'var(--font-montserrat)', fontSize: '0.68rem', color: 'var(--makay-dark-navy)', margin: 0 }}>
                        Total: ${activeCreditLine.total_owed.toFixed(2)}
                      </p>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

        {/* About */}
        <div className="profile-section">
          <div className="profile-section-header">
            <h2 className="profile-section-title">About</h2>
            {!editingBio && (
              <button className="profile-edit-btn" onClick={() => setEditingBio(true)}>
                <Edit3 size={16} /> Edit
              </button>
            )}
          </div>

          {editingBio ? (
            <div className="profile-bio-edit">
              <textarea
                className="profile-bio-textarea"
                value={bioInput}
                onChange={e => setBioInput(e.target.value)}
                placeholder="Tell the Makay community about yourself..."
                rows={3}
                maxLength={280}
              />
              <div className="profile-bio-actions">
                <button className="profile-save-btn" onClick={saveBio} disabled={saving}>
                  <Check size={16} /> {saving ? 'Saving...' : 'Save'}
                </button>
                <button className="profile-cancel-btn" onClick={() => { setEditingBio(false); setBioInput(profile.bio); }}>
                  <X size={16} /> Cancel
                </button>
              </div>
            </div>
          ) : (
            <p className="profile-bio-text">
              {profile.bio || <span className="profile-bio-empty">No bio yet. Click Edit to add one.</span>}
            </p>
          )}
        </div>

        {/* Recent Orders */}
        {orders.length > 0 && (
          <div className="profile-section">
            <div className="profile-section-header">
              <h2 className="profile-section-title">Recent Orders</h2>
              <a href="/orders" style={{ fontFamily: 'var(--font-montserrat)', fontSize: '0.8rem', color: 'var(--makay-peachy-rose)', textDecoration: 'none' }}>View all →</a>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
              {orders.map(o => (
                <a key={o.id} href={`/orders/${o.id}`} style={{ textDecoration: 'none', display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0.75rem 1rem', background: 'var(--makay-sand-cream)', borderRadius: '10px', gap: '1rem' }}>
                  <div style={{ minWidth: 0 }}>
                    <p style={{ fontFamily: 'var(--font-montserrat)', fontWeight: 600, fontSize: '0.8rem', color: 'var(--makay-dark-navy)', margin: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{o.id}</p>
                    <p style={{ fontFamily: 'var(--font-montserrat)', fontSize: '0.72rem', color: 'var(--makay-mauve)', margin: 0 }}>{new Date(o.created_at).toLocaleDateString()}</p>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexShrink: 0 }}>
                    <span style={{ fontFamily: 'var(--font-montserrat)', fontSize: '0.72rem', fontWeight: 600, textTransform: 'capitalize', color: o.status === 'delivered' ? '#10b981' : o.status === 'shipped' ? '#8b5cf6' : '#f59e0b' }}>{o.status}</span>
                    <span style={{ fontFamily: 'var(--font-playfair-display)', fontWeight: 700, fontSize: '0.95rem', color: 'var(--makay-peachy-rose)' }}>${Number(o.total).toFixed(2)}</span>
                  </div>
                </a>
              ))}
            </div>
          </div>
        )}

        </div>
      </div>
      {tutorialUI}
    </main>
  );
}
