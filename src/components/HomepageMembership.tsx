'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { animate, stagger } from 'animejs';
import { ArrowRight, Check } from 'lucide-react';
import { useSiteContent } from '@/components/providers/SiteContentProvider';
import {
  MEMBERSHIP_PLANS, PLAN_BENEFIT_IDS, planHasBenefit, type PlanKey,
} from '@/lib/membershipPlans';
import { usePlanCopy } from '@/components/membership/usePlanCopy';

const DEFAULT_IMAGES: Record<PlanKey, string> = {
  escape:    'https://d8j0ntlcm91z4.cloudfront.net/user_3EB2I1ekVpQy4uJr8950nm5Jt41/hf_20260719_025011_3811970f-3e59-49fb-9c36-e9d66f33d8ad.png',
  lifestyle: 'https://d8j0ntlcm91z4.cloudfront.net/user_3EB2I1ekVpQy4uJr8950nm5Jt41/hf_20260719_025018_a90c7985-632b-45b3-af61-3982b4a580e6.png',
  signature: 'https://d8j0ntlcm91z4.cloudfront.net/user_3EB2I1ekVpQy4uJr8950nm5Jt41/hf_20260719_025024_d50b049e-ae8b-481e-a3d8-e015ab48c01c.png',
};

function reducedMotion() {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export default function HomepageMembership() {
  const { t: tp, benefitTitle, benefitValue } = usePlanCopy();
  const { text, get } = useSiteContent();
  const [active, setActive] = useState<PlanKey>('lifestyle');
  const listRef = useRef<HTMLUListElement>(null);
  const priceRef = useRef<HTMLSpanElement>(null);
  const shownPrice = useRef(0);

  const plan = MEMBERSHIP_PLANS.find(p => p.key === active)!;
  const price = plan.prices.anual ?? plan.prices.mensual ?? 0;
  const image = (key: PlanKey) => get(`page:memberships:content:${key}_image`) || DEFAULT_IMAGES[key];
  const heading = text('page:memberships:content:heading', tp('title'));
  const tagLabel = text('page:memberships:content:tag_label', tp('eyebrow'));

  // Benefits re-enter and the price counts to the new value whenever the plan changes.
  useEffect(() => {
    const items = listRef.current?.querySelectorAll('li');
    const from = shownPrice.current;
    shownPrice.current = price;
    if (reducedMotion()) {
      if (priceRef.current) priceRef.current.textContent = String(price);
      return;
    }
    if (items?.length) {
      animate(items, { opacity: [0, 1], translateX: [-14, 0], delay: stagger(45), duration: 520, ease: 'outExpo' });
    }
    const counter = { v: from };
    animate(counter, {
      v: price, duration: 700, ease: 'outExpo',
      onUpdate: () => { if (priceRef.current) priceRef.current.textContent = String(Math.round(counter.v)); },
    });
  }, [active, price]);

  return (
    <section id="memberships" className="hm-mem">
      <style>{CSS}</style>

      <div className="hm-mem-stage" aria-hidden>
        {MEMBERSHIP_PLANS.map(p => (
          <img key={p.key} src={image(p.key)} alt="" className={`hm-mem-bg${p.key === active ? ' is-on' : ''}`} />
        ))}
        <div className="hm-mem-veil" style={{ ['--plan' as string]: plan.color }} />
      </div>

      <div className="hm-mem-inner">
        <header className="hm-mem-head">
          <p className="hm-mem-tag">{tagLabel}</p>
          <h2 className="hm-mem-title">{heading}</h2>
          <p className="hm-mem-lede">{tp('lede')}</p>
        </header>

        <div className="hm-mem-tabs" role="tablist" aria-label={tagLabel}>
          {MEMBERSHIP_PLANS.map(p => {
            const on = p.key === active;
            return (
              <button
                key={p.key}
                role="tab"
                aria-selected={on}
                className={`hm-mem-tab${on ? ' is-on' : ''}`}
                style={{ ['--plan' as string]: p.color }}
                onClick={() => setActive(p.key)}
              >
                <span className="hm-mem-tab-name">{p.name.replace('MAKAY ', '')}</span>
                <span className="hm-mem-tab-profile">{tp(`plan.${p.key}.profile`)}</span>
                {p.key === 'signature' && <span className="hm-mem-tab-flag">{tp('popular')}</span>}
              </button>
            );
          })}
        </div>

        <div className="hm-mem-panel" role="tabpanel" style={{ ['--plan' as string]: plan.color }}>
          <div className="hm-mem-price">
            <p className="hm-mem-tagline">«{tp(`plan.${plan.key}.tagline`)}»</p>
            <p className="hm-mem-amount">
              <small>US$</small><span ref={priceRef}>{price}</span>
              <em>{plan.prices.anual !== undefined ? tp('perYear') : tp('perMonth')}</em>
            </p>
            <p className="hm-mem-sub">
              {plan.prices.mensual !== undefined
                ? `US$${plan.prices.mensual} ${tp('perMonth')} · ${tp('monthlyNote', { total: plan.prices.mensual * 12 })}`
                : tp('oneTime')}
            </p>
            <div className="hm-mem-ctas">
              <Link href={`/products/${plan.productId}`} className="hm-mem-cta">
                {tp('choose', { name: plan.name.replace('MAKAY ', '') })} <ArrowRight size={16} />
              </Link>
              <Link href="/membership#benefits" className="hm-mem-link">{tp('seeAll')}</Link>
            </div>
          </div>

          <ul ref={listRef} className="hm-mem-benefits">
            {PLAN_BENEFIT_IDS.filter(id => planHasBenefit(plan, id)).map(id => (
              <li key={`${plan.key}-${id}`}>
                <Check size={14} strokeWidth={3} />
                <span><strong>{benefitTitle(id)}</strong>{benefitValue(plan, id)}</span>
              </li>
            ))}
          </ul>
        </div>

        <p className="hm-mem-note">{tp('sharedNote')}</p>
      </div>
    </section>
  );
}

const CSS = `
.hm-mem { position: relative; overflow: hidden; background: #120d09; color: #fff; isolation: isolate; }
.hm-mem-stage { position: absolute; inset: 0; z-index: -1; }
.hm-mem-bg { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; opacity: 0; transform: scale(1.08);
  transition: opacity 0.9s ease, transform 6s ease-out; }
.hm-mem-bg.is-on { opacity: 0.42; transform: scale(1); }
.hm-mem-veil { position: absolute; inset: 0;
  background: radial-gradient(120% 80% at 85% 10%, color-mix(in srgb, var(--plan) 30%, transparent) 0%, transparent 60%),
              linear-gradient(180deg, rgba(18,13,9,0.55) 0%, rgba(18,13,9,0.92) 55%, #120d09 100%);
  transition: background 0.6s ease; }
.hm-mem-inner { max-width: 1120px; margin: 0 auto; padding: clamp(3.5rem, 8vw, 6rem) 16px; }
.hm-mem-head { max-width: 680px; }
.hm-mem-tag { font-family: var(--font-montserrat); font-size: 0.7rem; font-weight: 700; letter-spacing: 0.22em; text-transform: uppercase;
  color: var(--makay-peachy-rose, #D4A574); margin: 0 0 0.9rem; }
.hm-mem-title { font-family: var(--font-playfair-display); font-size: clamp(2rem, 4.6vw, 3.25rem); line-height: 1.08; margin: 0 0 1rem; }
.hm-mem-lede { font-family: var(--font-montserrat); font-size: 0.95rem; line-height: 1.7; color: rgba(255,255,255,0.62); margin: 0; }
.hm-mem-tabs { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 0.75rem; margin: 2.5rem 0 1.25rem; }
.hm-mem-tab { position: relative; text-align: left; padding: 1rem 1.1rem 1.05rem; border-radius: 16px; cursor: pointer; color: #fff;
  background: rgba(255,255,255,0.04); border: 1px solid rgba(255,255,255,0.1); overflow: hidden;
  transition: border-color 0.25s, background 0.25s, transform 0.25s; }
.hm-mem-tab::after { content: ''; position: absolute; left: 0; bottom: 0; height: 3px; width: 0; background: var(--plan); transition: width 0.45s cubic-bezier(.2,.8,.2,1); }
.hm-mem-tab:hover { transform: translateY(-2px); border-color: color-mix(in srgb, var(--plan) 50%, transparent); }
.hm-mem-tab.is-on { background: color-mix(in srgb, var(--plan) 16%, transparent); border-color: color-mix(in srgb, var(--plan) 70%, transparent); }
.hm-mem-tab.is-on::after { width: 100%; }
.hm-mem-tab-name { display: block; font-family: var(--font-playfair-display); font-size: 1.3rem; font-weight: 700; }
.hm-mem-tab.is-on .hm-mem-tab-name { color: var(--plan); }
.hm-mem-tab-profile { display: block; margin-top: 0.2rem; font-family: var(--font-montserrat); font-size: 0.72rem; color: rgba(255,255,255,0.5); }
.hm-mem-tab-flag { position: absolute; top: 0.7rem; right: 0.7rem; font-family: var(--font-montserrat); font-size: 0.58rem; font-weight: 800;
  letter-spacing: 0.1em; text-transform: uppercase; color: #120d09; background: var(--plan); padding: 0.2rem 0.5rem; border-radius: 99px; }
.hm-mem-panel { display: grid; grid-template-columns: minmax(0, 0.9fr) minmax(0, 1.1fr); gap: clamp(1.5rem, 4vw, 3.5rem);
  padding: clamp(1.5rem, 3.5vw, 2.5rem); border-radius: 22px; background: rgba(18,13,9,0.6); backdrop-filter: blur(14px);
  border: 1px solid color-mix(in srgb, var(--plan) 35%, transparent); transition: border-color 0.4s; }
.hm-mem-tagline { font-family: var(--font-playfair-display); font-size: 1.15rem; font-style: italic; color: rgba(255,255,255,0.85); margin: 0 0 1.25rem; }
.hm-mem-amount { display: flex; align-items: baseline; gap: 0.35rem; margin: 0; font-family: var(--font-playfair-display); color: var(--plan); }
.hm-mem-amount small { font-size: 1.1rem; font-weight: 700; }
.hm-mem-amount span { font-size: clamp(3rem, 7vw, 4.5rem); font-weight: 700; line-height: 1; font-variant-numeric: tabular-nums; }
.hm-mem-amount em { font-family: var(--font-montserrat); font-style: normal; font-size: 0.85rem; color: rgba(255,255,255,0.55); }
.hm-mem-sub { font-family: var(--font-montserrat); font-size: 0.78rem; color: rgba(255,255,255,0.5); margin: 0.6rem 0 1.6rem; }
.hm-mem-ctas { display: flex; flex-wrap: wrap; align-items: center; gap: 1rem; }
.hm-mem-cta { display: inline-flex; align-items: center; gap: 0.5rem; padding: 0.9rem 1.6rem; border-radius: 99px; background: var(--plan);
  color: #120d09; font-family: var(--font-montserrat); font-weight: 700; font-size: 0.88rem; text-decoration: none;
  transition: transform 0.2s, box-shadow 0.2s; }
.hm-mem-cta:hover { transform: translateY(-2px); box-shadow: 0 10px 30px color-mix(in srgb, var(--plan) 45%, transparent); }
.hm-mem-link { font-family: var(--font-montserrat); font-size: 0.82rem; font-weight: 600; color: rgba(255,255,255,0.6); text-decoration: none; }
.hm-mem-link:hover { color: #fff; }
.hm-mem-benefits { list-style: none; margin: 0; padding: 0; display: grid; gap: 0.15rem; }
.hm-mem-benefits li { display: grid; grid-template-columns: 18px minmax(0, 1fr); gap: 0.7rem; align-items: start; padding: 0.7rem 0;
  border-bottom: 1px solid rgba(255,255,255,0.08); font-family: var(--font-montserrat); font-size: 0.84rem; color: rgba(255,255,255,0.7); }
.hm-mem-benefits li svg { color: var(--plan); margin-top: 3px; }
.hm-mem-benefits strong { display: block; color: #fff; font-weight: 700; font-size: 0.8rem; letter-spacing: 0.02em; margin-bottom: 0.1rem; }
.hm-mem-note { font-family: var(--font-montserrat); font-size: 0.72rem; line-height: 1.6; color: rgba(255,255,255,0.4); margin: 1.25rem 0 0; max-width: 820px; }
@media (max-width: 820px) {
  .hm-mem-panel { grid-template-columns: minmax(0, 1fr); }
}
@media (max-width: 560px) {
  .hm-mem-tabs { grid-template-columns: minmax(0, 1fr); }
  .hm-mem-tab-flag { top: 50%; transform: translateY(-50%); }
}
@media (prefers-reduced-motion: reduce) {
  .hm-mem-bg, .hm-mem-tab, .hm-mem-tab::after, .hm-mem-cta { transition: none; }
}
`;
