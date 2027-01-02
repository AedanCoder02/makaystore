'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import {
  Check, RotateCcw, HelpCircle, Globe, ShoppingBag, Package, CreditCard,
  Loader, ExternalLink, Wand2, Globe2, Eye, EyeOff, CreditCard as CardIcon,
  PanelLeftClose, PanelLeftOpen, Calendar, Crown,
} from 'lucide-react';
import ImageUpload from '@/components/seller/ImageUpload';
import MediaUpload from '@/components/seller/MediaUpload';
import { useTutorialStore } from '@/stores/tutorialStore';
import { useTutorialOverlay } from '@/hooks/useTutorialOverlay';
import { HERO_KEYS, HERO_DEFAULTS } from '@/lib/heroStyle';
import { STUDIO_PREVIEW_MESSAGE } from '@/components/providers/SiteContentProvider';
import {
  FONT_OPTIONS, SCALE_OPTIONS, BODY_SIZE_OPTIONS, LETTER_SPACING_OPTIONS, TYPOGRAPHY_DEFAULTS,
  isHex, isFontName, googleFontHref,
} from '@/lib/pageStyle';
import { CardCanvas, type CardLayout, type CardColors, DEFAULT_CARD_LAYOUT, DEFAULT_CARD_COLORS, CARD_TEMPLATES, ELEMENT_LABELS, mergeLayout } from '@/components/CardDesigner';

// ── Brand presets ──────────────────────────────────────────────────────────
const PRESETS: Record<string, Record<string, string>> = {
  'makay-default':  { '--makay-peachy-rose': '#D4A574', '--makay-soft-coral': '#E8B4A6', '--makay-sand-cream': '#F5EFE5', '--makay-premium-cream': '#FFF8F0', '--makay-ocean-teal': '#4A9FB5', '--makay-warm-gold': '#D4AF37', '--makay-dark-navy': '#2C2C2C', '--makay-mauve': '#A89080' },
  'dark-luxury':    { '--makay-peachy-rose': '#C9A96E', '--makay-soft-coral': '#B8956A', '--makay-sand-cream': '#1E1A14', '--makay-premium-cream': '#141210', '--makay-ocean-teal': '#6B9FAF', '--makay-warm-gold': '#D4AF37', '--makay-dark-navy': '#F5F0E8', '--makay-mauve': '#9E8E7E' },
  'ocean-breeze':   { '--makay-peachy-rose': '#4A9FB5', '--makay-soft-coral': '#6BB5C8', '--makay-sand-cream': '#EAF5F8', '--makay-premium-cream': '#F0FAFC', '--makay-ocean-teal': '#2A7B8C', '--makay-warm-gold': '#7BB8C6', '--makay-dark-navy': '#1A3A4A', '--makay-mauve': '#6A8A96' },
  'sunset-coral':   { '--makay-peachy-rose': '#E8856A', '--makay-soft-coral': '#F0A090', '--makay-sand-cream': '#FDF0EC', '--makay-premium-cream': '#FEF8F6', '--makay-ocean-teal': '#D4826A', '--makay-warm-gold': '#E8A080', '--makay-dark-navy': '#2A1A16', '--makay-mauve': '#B07868' },
  'minimal-white':  { '--makay-peachy-rose': '#1A1A1A', '--makay-soft-coral': '#555555', '--makay-sand-cream': '#F2F2F2', '--makay-premium-cream': '#FFFFFF', '--makay-ocean-teal': '#333333', '--makay-warm-gold': '#888888', '--makay-dark-navy': '#0A0A0A', '--makay-mauve': '#777777' },
};
const PRESET_LABELS: Record<string, string> = {
  'makay-default': 'Makay Default', 'dark-luxury': 'Dark Luxury',
  'ocean-breeze': 'Ocean Breeze', 'sunset-coral': 'Sunset Coral', 'minimal-white': 'Minimal White',
};
const COLOR_LABELS: Record<string, string> = {
  '--makay-peachy-rose':   'Primary — buttons & headings',
  '--makay-soft-coral':    'Secondary accent',
  '--makay-sand-cream':    'Card & section background',
  '--makay-premium-cream': 'Page background',
  '--makay-ocean-teal':    'Teal accent',
  '--makay-warm-gold':     'Gold highlight',
  '--makay-dark-navy':     'Body text & dark elements',
  '--makay-mauve':         'Secondary / muted text',
};

// ── Pages ─────────────────────────────────────────────────────────────────
// sectionOnly: a homepage section, not a page. Only its text/images are
// editable; page colors and typography apply to whole pages.
const PAGES: { id: string; label: string; icon: typeof Globe; src: string; sectionOnly?: boolean }[] = [
  { id: 'global',         label: 'Global Brand',   icon: Globe2,      src: '/'           },
  { id: 'home',           label: 'Home',            icon: Globe,       src: '/'           },
  { id: 'events',         label: 'Events Section',  icon: Calendar,    src: '/#events',      sectionOnly: true },
  { id: 'memberships',    label: 'Memberships',     icon: Crown,       src: '/#memberships', sectionOnly: true },
  { id: 'products',       label: 'Products',        icon: ShoppingBag, src: '/products'   },
  { id: 'product-detail', label: 'Product Detail',  icon: Package,     src: '/products'   }, // replaced by a real product on load
  { id: 'checkout',       label: 'Checkout',        icon: CreditCard,  src: '/checkout'   },
];
// Page overrides start empty and inherit the global brand color until set.
const PAGE_COLOR_CONTROLS = [
  { key: 'bg',        label: 'Page Background',   cssVar: '--makay-premium-cream' },
  { key: 'sectionBg', label: 'Section Background', cssVar: '--makay-sand-cream'    },
  { key: 'primary',   label: 'Primary / Buttons',  cssVar: '--makay-peachy-rose'   },
  { key: 'text',      label: 'Body Text',           cssVar: '--makay-dark-navy'     },
  { key: 'muted',     label: 'Muted / Labels',      cssVar: '--makay-mauve'         },
];
const CONTENT_FIELDS: Record<string, {key:string;label:string;type:'text'|'textarea'|'image'|'video';placeholder:string}[]> = {
  home: [
    { key:'heroVideo',       label:'Hero Background Video',   type:'video',    placeholder:''                          },
    { key:'heroTitle',       label:'Hero Headline',           type:'text',     placeholder:'Your Connection Refuge'    },
    { key:'heroSubtitle',    label:'Hero Subtitle',           type:'textarea', placeholder:'Discover clothing...'      },
    { key:'ctaText',         label:'CTA Button',              type:'text',     placeholder:'Explore Collection'        },
    { key:'featuredTitle',   label:'Featured Section Title',  type:'text',     placeholder:'Featured Collection'       },
    { key:'featuredSubtitle',label:'Featured Subtitle',       type:'text',     placeholder:'Handpicked for the season' },
    { key:'offer_eyebrow', label:'Experience Eyebrow', type:'text', placeholder:'The experience' },
    { key:'offer_food_title', label:'Food Tile Title', type:'text', placeholder:'Food' },
    { key:'offer_food_text', label:'Food Tile Text', type:'textarea', placeholder:'' },
    { key:'offer_food_image', label:'Food Tile Image', type:'image', placeholder:'https://...' },
    { key:'offer_food_link', label:'Food Tile Link', type:'text', placeholder:'/reservations' },
    { key:'offer_drinks_title', label:'Drinks Tile Title', type:'text', placeholder:'Drinks' },
    { key:'offer_drinks_text', label:'Drinks Tile Text', type:'textarea', placeholder:'' },
    { key:'offer_drinks_image', label:'Drinks Tile Image', type:'image', placeholder:'https://...' },
    { key:'offer_drinks_link', label:'Drinks Tile Link', type:'text', placeholder:'/reservations' },
    { key:'offer_people_title', label:'People Tile Title', type:'text', placeholder:'People' },
    { key:'offer_people_text', label:'People Tile Text', type:'textarea', placeholder:'' },
    { key:'offer_people_image', label:'People Tile Image', type:'image', placeholder:'https://...' },
    { key:'offer_people_link', label:'People Tile Link', type:'text', placeholder:'/reservations' },
    { key:'offer_events_title', label:'Events Tile Title', type:'text', placeholder:'Events' },
    { key:'offer_events_text', label:'Events Tile Text', type:'textarea', placeholder:'' },
    { key:'offer_events_image', label:'Events Tile Image', type:'image', placeholder:'https://...' },
    { key:'offer_events_link', label:'Events Tile Link', type:'text', placeholder:'/reservations' },
    { key:'why_title', label:'Why Makay Title', type:'text', placeholder:'More than a day at the beach' },
    { key:'why_text', label:'Why Makay Text', type:'textarea', placeholder:'' },
    { key:'why_sea_title', label:'Why: Sea Title', type:'text', placeholder:'' },
    { key:'why_sea_text', label:'Why: Sea Text', type:'textarea', placeholder:'' },
    { key:'why_sunset_title', label:'Why: Sunset Title', type:'text', placeholder:'' },
    { key:'why_sunset_text', label:'Why: Sunset Text', type:'textarea', placeholder:'' },
    { key:'why_music_title', label:'Why: Music Title', type:'text', placeholder:'' },
    { key:'why_music_text', label:'Why: Music Text', type:'textarea', placeholder:'' },
    { key:'why_service_title', label:'Why: Service Title', type:'text', placeholder:'' },
    { key:'why_service_text', label:'Why: Service Text', type:'textarea', placeholder:'' },
    { key:'day_title', label:'A Day at Makay Title', type:'text', placeholder:'From sunrise to the last song' },
    { key:'day_morning_time', label:'Day: Morning Time', type:'text', placeholder:'' },
    { key:'day_morning_title', label:'Day: Morning Title', type:'text', placeholder:'' },
    { key:'day_morning_text', label:'Day: Morning Text', type:'textarea', placeholder:'' },
    { key:'day_noon_time', label:'Day: Noon Time', type:'text', placeholder:'' },
    { key:'day_noon_title', label:'Day: Noon Title', type:'text', placeholder:'' },
    { key:'day_noon_text', label:'Day: Noon Text', type:'textarea', placeholder:'' },
    { key:'day_sunset_time', label:'Day: Sunset Time', type:'text', placeholder:'' },
    { key:'day_sunset_title', label:'Day: Sunset Title', type:'text', placeholder:'' },
    { key:'day_sunset_text', label:'Day: Sunset Text', type:'textarea', placeholder:'' },
    { key:'day_night_time', label:'Day: Night Time', type:'text', placeholder:'' },
    { key:'day_night_title', label:'Day: Night Title', type:'text', placeholder:'' },
    { key:'day_night_text', label:'Day: Night Text', type:'textarea', placeholder:'' },
    { key:'community_title', label:'Community Title', type:'text', placeholder:'What our guests say' },
    { key:'footer_tagline',   label:'Footer Tagline',            type:'textarea', placeholder:'See you on the sand...' },
    { key:'footer_address',   label:'Footer Address',            type:'text',     placeholder:'Playa Guacuco, Isla de Margarita' },
    { key:'footer_hours',     label:'Footer Opening Hours',      type:'text',     placeholder:'' },
    { key:'footer_whatsapp',  label:'Footer WhatsApp Number',    type:'text',     placeholder:'+58 414 296 6058' },
    { key:'footer_instagram', label:'Footer Instagram Handle',   type:'text',     placeholder:'' },
    { key:'footer_email',     label:'Footer Contact Email',      type:'text',     placeholder:'' },
  ],
  products: [
    { key:'pageTitle',   label:'Page Heading',       type:'text', placeholder:'Our Collection'          },
    { key:'pageSubtitle',label:'Page Subheading',    type:'text', placeholder:'Discover our full range' },
    { key:'emptyState',  label:'No Results Message', type:'text', placeholder:'No products found.'      },
  ],
  'product-detail': [
    { key:'addToCart',   label:'Add to Cart Button',    type:'text', placeholder:'Add to Cart'       },
    { key:'reviewsTitle',label:'Reviews Section Title', type:'text', placeholder:'Customer Reviews'  },
    { key:'relatedTitle',label:'Related Products',      type:'text', placeholder:'You May Also Like' },
  ],
  checkout: [
    { key:'shippingTitle',label:'Shipping Section Title',      type:'text', placeholder:'Shipping Info'       },
    { key:'continueBtn',  label:'Continue to Payment Button',  type:'text', placeholder:'Continue to Payment' },
    { key:'summaryTitle', label:'Order Summary Title',         type:'text', placeholder:'Order Summary'       },
    { key:'placeOrderBtn',label:'Confirm Payment Button',      type:'text', placeholder:'Confirm payment'     },
  ],
  events: [
    { key:'bg_image',   label:'Background Image',       type:'image',    placeholder:'https://...' },
    { key:'tag_label',  label:'Tag Label (small caps)', type:'text',     placeholder:'Beach Club Events' },
    { key:'heading',    label:'Section Heading',         type:'text',     placeholder:'Upcoming Experiences' },
    { key:'view_all',   label:'"View All" Link Text',    type:'text',     placeholder:'View all events' },
    { key:'no_events',  label:'Empty State Message',     type:'text',     placeholder:'No upcoming events yet.' },
  ],
  memberships: [
    { key:'heading',        label:'Section Heading',           type:'text',     placeholder:'Join the Beach Club' },
    { key:'tag_label',      label:'Tag Label (small caps)',    type:'text',     placeholder:'Membership Program' },
    { key:'escape_label',    label:'Escape Plan Name',             type:'text',     placeholder:'MAKAY Escape' },
    { key:'escape_image',    label:'Escape Image',                 type:'image',    placeholder:'https://...' },
    { key:'escape_perks',    label:'Escape Perks (one per line)',  type:'textarea', placeholder:'US$300 per year\n36 beach days a year\nUp to 12 guest days' },
    { key:'lifestyle_label', label:'Lifestyle Plan Name',          type:'text',     placeholder:'MAKAY Lifestyle' },
    { key:'lifestyle_image', label:'Lifestyle Image',              type:'image',    placeholder:'https://...' },
    { key:'lifestyle_perks', label:'Lifestyle Perks (one per line)', type:'textarea', placeholder:'US$480 per year\n72 beach days a year\nUp to 24 guest days' },
    { key:'signature_label', label:'Signature Plan Name',          type:'text',     placeholder:'MAKAY Signature' },
    { key:'signature_image', label:'Signature Image',              type:'image',    placeholder:'https://...' },
    { key:'signature_perks', label:'Signature Perks (one per line)', type:'textarea', placeholder:'US$60 per month or US$600 per year\n36 separate guest days' },
  ],
};

interface PageState { colors: Record<string,string>; typography: Record<string,string>; content: Record<string,string>; }
// Everything starts empty: an empty color inherits the global brand, an empty
// typography option uses the site default, and an empty text field falls back
// to the translated copy. Only real overrides are saved.
function makeDefaultPage(): PageState {
  return { colors: {}, typography: {}, content: {} };
}
const typo = (ps: PageState, k: string) => ps.typography[k] || TYPOGRAPHY_DEFAULTS[k];

/** Settings patch for one page; null deletes a key so the page falls back. */
function pagePatch(pid: string, ps: PageState): Record<string,string|null> {
  const patch: Record<string,string|null> = {};
  const sectionOnly = PAGES.find(p => p.id === pid)?.sectionOnly;
  if (!sectionOnly) {
    PAGE_COLOR_CONTROLS.forEach(c => { patch[`page:${pid}:colors:${c.key}`] = isHex(ps.colors[c.key]) ? ps.colors[c.key] : null; });
    Object.keys(TYPOGRAPHY_DEFAULTS).forEach(k => {
      const v = ps.typography[k];
      patch[`page:${pid}:typography:${k}`] = v && v !== TYPOGRAPHY_DEFAULTS[k] ? v : null;
    });
    const custom = ps.typography.headingFontCustomName;
    patch[`page:${pid}:typography:headingFontCustomName`] = ps.typography.headingFont === 'custom' && isFontName(custom) ? custom.trim() : null;
  }
  Object.entries(ps.content).forEach(([k, v]) => { patch[`page:${pid}:content:${k}`] = v && v.trim() ? v : null; });
  return patch;
}

// Imported from CardDesigner: ELEMENT_LABELS covers all keys including custom1/2/3
const CARD_ELEMENT_LABELS = ELEMENT_LABELS;

type StudioSection = 'pages' | 'card';
type PageSubTab = 'colors' | 'typography' | 'content';
type SaveState = 'idle' | 'saving' | 'saved';

export default function StudioEditor() {
  const [section, setSection] = useState<StudioSection>('pages');
  const [activePage, setActivePage] = useState('global');
  const [pageSubTab, setPageSubTab] = useState<PageSubTab>('colors');
  const [brandSubSection, setBrandSubSection] = useState<'presets'|'custom'>('presets');

  // Brand colors (global)
  const [activePreset, setActivePreset] = useState('makay-default');
  const [colors, setColors] = useState<Record<string,string>>(
    Object.keys(COLOR_LABELS).reduce((a,k) => ({ ...a, [k]: PRESETS['makay-default'][k] }), {})
  );

  // Per-page states
  const [pageStates, setPageStates] = useState<Record<string,PageState>>(
    Object.fromEntries(PAGES.filter(p=>p.id!=='global').map(p=>[p.id, makeDefaultPage()]))
  );

  // Card
  const [cardLayout, setCardLayout] = useState<CardLayout>(DEFAULT_CARD_LAYOUT);
  const [cardColors, setCardColors] = useState<CardColors>(DEFAULT_CARD_COLORS);
  const [activeCardEl, setActiveCardEl] = useState<keyof CardLayout | null>(null);
  const cardRef = useRef<HTMLDivElement>(null);

  // Preview (iframe)
  const [iframeReady, setIframeReady] = useState(false);
  const [previewSrc, setPreviewSrc] = useState('/');
  const [productDetailSrc, setProductDetailSrc] = useState('/products');
  const pageSrc = (id: string) => id === 'product-detail' ? productDetailSrc : (PAGES.find(p => p.id === id)?.src ?? '/');
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const [panelCollapsed, setPanelCollapsed] = useState(false);

  // Save states
  const [saves, setSaves] = useState<Record<string,SaveState>>({});
  // Saving before the stored settings load would delete overrides it hasn't seen.
  const [loadState, setLoadState] = useState<'loading'|'ready'|'error'>('loading');

  // Which language the text fields edit: both (neutral key), or one language
  // only (key@es / key@en), which wins over the neutral value on the site.
  const [contentLang, setContentLang] = useState<'all'|'es'|'en'>('all');
  const langSuffix = contentLang === 'all' ? '' : `@${contentLang}`;

  // Hero title styling (page:home:hero:*)
  const [heroStyle, setHeroStyle] = useState<Record<string,string>>({});
  const heroVal = (k: keyof typeof HERO_KEYS) => heroStyle[HERO_KEYS[k]] ?? HERO_DEFAULTS[k];
  const setHeroVal = (k: keyof typeof HERO_KEYS, v: string) => setHeroStyle(h => ({ ...h, [HERO_KEYS[k]]: v }));
  const heroPatch = () => Object.fromEntries(Object.entries(heroStyle).map(([k, v]) => [k, v === '' ? null : v]));

  const tutorialStore = useTutorialStore();
  const tutorialUI = useTutorialOverlay('studio-tour');

  // ── Load settings ──────────────────────────────────────────────────────
  useEffect(() => {
    fetch('/api/theme', { cache: 'no-store' }).then(r => { if (!r.ok) throw new Error(String(r.status)); return r.json(); }).then((data: Record<string,string>) => {
      const loaded: Record<string,string> = {};
      Object.keys(COLOR_LABELS).forEach(k => { if (isHex(data[k])) loaded[k] = data[k]; });
      if (Object.keys(loaded).length) {
        setColors(c => ({ ...c, ...loaded }));
        const match = Object.entries(PRESETS).find(([, p]) => Object.keys(COLOR_LABELS).every(k => (loaded[k] ?? '').toLowerCase() === p[k].toLowerCase()));
        setActivePreset(match ? match[0] : '');
      }
      if (data['card_layout']) { try { setCardLayout(mergeLayout(JSON.parse(data['card_layout']))); } catch {} }
      if (data['card_colors']) { try { setCardColors(JSON.parse(data['card_colors'])); } catch {} }
      setHeroStyle(Object.fromEntries(Object.entries(data).filter(([k]) => k.startsWith('page:home:hero:'))));
      setPageStates(prev => {
        const next = { ...prev };
        PAGES.filter(p=>p.id!=='global').forEach(({ id: pid }) => {
          const ps = makeDefaultPage();
          Object.entries(data).forEach(([k, v]) => {
            const cm = k.match(new RegExp(`^page:${pid}:colors:(.+)$`));    if (cm) { ps.colors[cm[1]] = v; return; }
            const tm = k.match(new RegExp(`^page:${pid}:typography:(.+)$`)); if (tm) { ps.typography[tm[1]] = v; return; }  // includes headingFontCustomName
            const nm = k.match(new RegExp(`^page:${pid}:content:(.+)$`));   if (nm) { ps.content[nm[1]] = v; }
          });
          next[pid] = ps;
        });
        return next;
      });
      setLoadState('ready');
    }).catch(() => setLoadState('error'));
    // Product Detail previews a real product (ids are not sequential numbers).
    fetch('/api/products').then(r => r.ok ? r.json() : []).then((list: { id?: string|number }[]) => {
      const id = Array.isArray(list) ? list.find(p => p?.id != null)?.id : undefined;
      if (id != null) setProductDetailSrc(`/products/${encodeURIComponent(String(id))}`);
    }).catch(() => {});
  }, []);

  useEffect(() => {
    if (!tutorialStore.isCompleted('studio-tour') && !tutorialStore.currentTutorial) {
      tutorialStore.showTutorial('studio-tour');
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ── Live preview: post every unsaved edit (brand colors, page colors and
  // typography, text, hero style) to the site in the iframe.
  // SiteContentProvider there merges them and the site re-renders; '' means
  // "unset", so cleared fields fall back exactly as they will once saved.
  const allPatch = useCallback((): Record<string,string|null> => {
    const patch: Record<string,string|null> = { ...colors };
    PAGES.filter(p => p.id !== 'global').forEach(({ id: pid }) => Object.assign(patch, pagePatch(pid, pageStates[pid] ?? makeDefaultPage())));
    Object.assign(patch, Object.fromEntries(Object.entries(heroStyle).map(([k, v]) => [k, v === '' ? null : v])));
    return patch;
  }, [colors, pageStates, heroStyle]);

  const postPreview = useCallback(() => {
    const win = iframeRef.current?.contentWindow;
    if (!win || activePage === 'global') return;
    const settings: Record<string,string> = {};
    Object.entries(allPatch()).forEach(([k, v]) => { settings[k] = v ?? ''; });
    win.postMessage({ type: STUDIO_PREVIEW_MESSAGE, settings }, window.location.origin);
  }, [activePage, allPatch]);

  useEffect(() => {
    const onMsg = (e: MessageEvent) => {
      if (e.origin === window.location.origin && e.data?.type === `${STUDIO_PREVIEW_MESSAGE}:ready`) postPreview();
    };
    window.addEventListener('message', onMsg);
    return () => window.removeEventListener('message', onMsg);
  }, [postPreview]);

  useEffect(() => {
    if (activePage !== 'global') {
      setPreviewSrc(pageSrc(activePage));
      setIframeReady(false);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activePage, productDetailSrc]);

  useEffect(() => {
    if (iframeReady) postPreview();
  }, [iframeReady, postPreview]);

  // ── Save helpers ───────────────────────────────────────────────────────
  const setSaveState = (key: string, state: SaveState) => {
    setSaves(s => ({ ...s, [key]: state }));
    if (state === 'saved') setTimeout(() => setSaves(s => ({ ...s, [key]: 'idle' })), 2500);
  };

  const [saveError, setSaveError] = useState('');
  const showError = (msg: string) => {
    setSaveError(msg);
    setTimeout(() => setSaveError(''), 4500);
  };

  // Half-typed hex values would be saved as broken colors; stop and say which.
  const badColor = (entries: [string, string | null | undefined][]) =>
    entries.find(([, v]) => v != null && v !== '' && !isHex(v))?.[0];

  // The API merges on the server; send only what changed. null deletes a key.
  const patchSettings = async (patch: Record<string,string|null>, verb = 'guardar'): Promise<boolean> => {
    if (loadState !== 'ready') { showError('Settings have not loaded yet. Reload the page and try again.'); return false; }
    try {
      const res = await fetch('/api/admin/theme', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        showError(body.error ?? `Error ${res.status} al ${verb}`);
        return false;
      }
      return true;
    } catch {
      showError(`Sin conexión: no se pudo ${verb}`);
      return false;
    }
  };

  // Force a real reload so the saved settings are rendered by the server.
  const reloadPreview = () => {
    const el = iframeRef.current;
    if (!el) return;
    setIframeReady(false);
    try { el.contentWindow?.location.reload(); } catch { el.src = el.src; }
  };

  const run = async (key: string, patch: Record<string,string|null> | null, verb?: string) => {
    if (!patch) return;
    setSaveState(key, 'saving');
    const ok = await patchSettings(patch, verb);
    setSaveState(key, ok ? 'saved' : 'idle');
    if (ok && activePage !== 'global' && section === 'pages') reloadPreview();
  };

  const brandPatch = () => {
    const bad = badColor(Object.entries(colors));
    if (bad) { showError(`Color inválido: ${COLOR_LABELS[bad] ?? bad}`); return null; }
    return { ...colors };
  };
  const cardPatch = () => {
    const bad = badColor(['bg_from','bg_to','text','accent'].map(k => [k, String(cardColors[k as keyof CardColors] ?? '')]));
    if (bad) { showError(`Color inválido en la tarjeta: ${bad}`); return null; }
    return { card_layout: JSON.stringify(cardLayout), card_colors: JSON.stringify(cardColors) };
  };
  const pagePatchChecked = (pid: string) => {
    const ps = pageStates[pid] ?? makeDefaultPage();
    const bad = badColor(Object.entries(ps.colors));
    if (bad) { showError(`Color inválido en ${PAGES.find(p => p.id === pid)?.label}: ${PAGE_COLOR_CONTROLS.find(c => c.key === bad)?.label ?? bad}`); return null; }
    if (ps.typography.headingFont === 'custom' && !isFontName(ps.typography.headingFontCustomName)) {
      showError('Escribe el nombre de la Google Font (solo letras, números y espacios)'); return null;
    }
    return pagePatch(pid, ps);
  };

  const saveBrand = () => run('global', brandPatch());
  const saveCard = () => run('card', cardPatch());
  const saveCurrentPage = () => {
    const patch = pagePatchChecked(activePage);
    if (patch && activePage === 'home') Object.assign(patch, heroPatch());
    return run(`page-${activePage}`, patch);
  };

  const publishAll = async () => {
    const brand = brandPatch(); if (!brand) return;
    const card = cardPatch(); if (!card) return;
    const patch: Record<string,string|null> = { ...brand, ...card };
    for (const { id: pid } of PAGES.filter(p => p.id !== 'global')) {
      const pp = pagePatchChecked(pid); if (!pp) return;
      Object.assign(patch, pp);
    }
    Object.assign(patch, heroPatch());
    return run('all', patch, 'publicar');
  };

  const SaveBtn = ({ id, onClick }: { id: string; onClick: () => void }) => {
    const state = saves[id] ?? 'idle';
    return (
      <button className="studio-save-btn" onClick={onClick} disabled={state === 'saving' || loadState !== 'ready'}>
        {state === 'saving' && <Loader size={13} className="studio-spin" />}
        {state === 'saved'  && <Check size={13} />}
        {state === 'saved' ? 'Saved' : state === 'saving' ? 'Saving…' : 'Save'}
      </button>
    );
  };

  const applyPreset = (key: string) => {
    setColors({ ...PRESETS[key] });
    setActivePreset(key);
  };
  const currentPage = PAGES.find(p => p.id === activePage);
  const sectionOnly = !!currentPage?.sectionOnly;
  const subTab: PageSubTab = sectionOnly ? 'content' : pageSubTab;

  const current = pageStates[activePage] ?? makeDefaultPage();
  const updatePageColor = (k: string, v: string) =>
    setPageStates(s => ({ ...s, [activePage]: { ...s[activePage], colors: { ...s[activePage].colors, [k]: v } } }));
  const updatePageTypography = (k: string, v: string) =>
    setPageStates(s => ({ ...s, [activePage]: { ...s[activePage], typography: { ...s[activePage].typography, [k]: v } } }));
  const updatePageContent = (k: string, v: string) =>
    setPageStates(s => ({ ...s, [activePage]: { ...s[activePage], content: { ...s[activePage].content, [k]: v } } }));

  const allSaveState = saves['all'] ?? 'idle';

  return (
    <div className="studio-root">
      {tutorialUI}
      {saveError && <div className="admin-toast" role="alert" style={{ background: '#ef4444', position: 'fixed', top: '1rem', right: '1rem', zIndex: 9999 }}>{saveError}</div>}
      {loadState === 'error' && (
        <div className="admin-toast" role="alert" style={{ background: '#ef4444', position: 'fixed', bottom: '1rem', right: '1rem', zIndex: 9999 }}>
          No se pudieron cargar los ajustes guardados. Guardar está desactivado para no borrar nada. Recarga la página.
        </div>
      )}

      {/* ── Top bar ─────────────────────────────────────────────────── */}
      <div className="studio-topbar">
        <div className="studio-topbar-left">
          <Wand2 size={18} className="studio-topbar-icon" />
          <div>
            <h1 className="studio-title">Storefront Studio</h1>
            <p className="studio-subtitle">
              Brand, pages, content — <strong>Guacuco only</strong>. La Marina is a separate site, managed in its own codebase.
            </p>
          </div>
        </div>

        <nav className="studio-section-tabs">
          {([
            { id: 'pages', label: 'Pages' },
            { id: 'card',  label: 'Member Card' },
          ] as { id: StudioSection; label: string }[]).map(({ id, label }) => (
            <button
              key={id}
              className={`studio-section-tab${section === id ? ' active' : ''}`}
              onClick={() => setSection(id)}
            >
              {id === 'pages' ? <Globe size={14} /> : <CardIcon size={14} />}
              {label}
            </button>
          ))}
        </nav>

        <div className="studio-topbar-right">
          <button className="studio-btn-ghost" onClick={() => tutorialStore.showTutorial('studio-tour')} aria-label="Show Studio tour" title="Studio tour">
            <HelpCircle size={15} />
          </button>
          {section === 'pages' && activePage !== 'global' && (
            <>
              <a href={pageSrc(activePage)} target="_blank" rel="noreferrer" className="studio-btn-ghost" title="Preview this edit on Guacuco">
                <ExternalLink size={14} /> Preview Guacuco
              </a>
              <a
                href={`https://marina.makaybeachclub.com${activePage === 'product-detail' ? '/products' : pageSrc(activePage)}`}
                target="_blank"
                rel="noreferrer"
                className="studio-btn-ghost"
                title="La Marina has no editor — this just opens its live site for comparison"
              >
                <ExternalLink size={14} /> View La Marina
              </a>
            </>
          )}
          <button
            className={`studio-publish-btn${allSaveState === 'saved' ? ' saved' : ''}`}
            onClick={publishAll}
            disabled={allSaveState === 'saving' || loadState !== 'ready'}
          >
            {allSaveState === 'saving' && <Loader size={14} className="studio-spin" />}
            {allSaveState === 'saved'  && <Check size={14} />}
            {allSaveState === 'saved' ? 'Published!' : allSaveState === 'saving' ? 'Publishing…' : 'Publish All'}
          </button>
        </div>
      </div>

      {/* ── Body ────────────────────────────────────────────────────── */}
      <div className="studio-body" style={{ gridTemplateColumns: panelCollapsed ? '0 1fr' : '340px 1fr' }}>

        {/* ── PAGES TAB ─────────────────────────────────────────────── */}
        {section === 'pages' && (
          <>
            {/* Left: controls */}
            <div className="studio-controls" data-lenis-prevent>
              <div className="studio-panel">

                {/* Page selector */}
                <div className="studio-page-tabs">
                  {PAGES.map(p => {
                    const Icon = p.icon;
                    return (
                      <button
                        key={p.id}
                        className={`studio-page-tab${activePage === p.id ? ' active' : ''}`}
                        onClick={() => setActivePage(p.id)}
                      >
                        <Icon size={12} /> {p.label}
                      </button>
                    );
                  })}
                </div>

                {/* ── GLOBAL BRAND ── */}
                {activePage === 'global' && (
                  <>
                    <div className="studio-panel-header">
                      <span>Global Brand & Colors</span>
                      <SaveBtn id="global" onClick={saveBrand} />
                    </div>

                    <p className="studio-hint">The palette for the whole Guacuco site. Pages can override some of these colors in their own Colors tab.</p>
                    {(
                      <>
                        <div className="studio-subtabs" style={{ marginBottom: '0.75rem' }}>
                          <button className={`studio-subtab${brandSubSection==='presets'?' active':''}`} onClick={() => setBrandSubSection('presets')}>Presets</button>
                          <button className={`studio-subtab${brandSubSection==='custom'?' active':''}`}  onClick={() => setBrandSubSection('custom')}>Custom</button>
                        </div>

                        {brandSubSection === 'presets' && (
                          <div className="studio-preset-grid">
                            {Object.entries(PRESET_LABELS).map(([key, label]) => (
                              <button key={key} className={`studio-preset-btn${activePreset===key?' active':''}`} onClick={() => applyPreset(key)}>
                                <div className="studio-preset-swatches">
                                  <span style={{ background: PRESETS[key]['--makay-peachy-rose'] }} />
                                  <span style={{ background: PRESETS[key]['--makay-premium-cream'] }} />
                                  <span style={{ background: PRESETS[key]['--makay-dark-navy'] }} />
                                </div>
                                <span className="studio-preset-label">{label}</span>
                                {activePreset===key && <Check size={11} className="studio-preset-check" />}
                              </button>
                            ))}
                          </div>
                        )}

                        {brandSubSection === 'custom' && (
                          <div className="studio-color-list">
                            {Object.entries(COLOR_LABELS).map(([key, label]) => (
                              <div key={key} className="studio-color-row">
                                <label className="studio-color-label">{label}</label>
                                <div className="studio-color-inputs">
                                  <input type="color" aria-label={label} value={isHex(colors[key]) && colors[key].length === 7 ? colors[key] : '#000000'} onChange={e => {
                                    setColors(c => ({ ...c, [key]: e.target.value })); setActivePreset('');
                                  }} className="studio-color-picker" />
                                  <input type="text" aria-label={`${label} hex`} value={colors[key]??''} onChange={e => {
                                    if (/^#[0-9A-Fa-f]{0,6}$/.test(e.target.value)) {
                                      setColors(c => ({ ...c, [key]: e.target.value })); setActivePreset('');
                                    }
                                  }} className="studio-color-hex" />
                                </div>
                              </div>
                            ))}
                            <button className="studio-reset-btn" onClick={() => applyPreset('makay-default')}>
                              <RotateCcw size={12} /> Reset to Makay Default
                            </button>
                          </div>
                        )}
                      </>
                    )}

                  </>
                )}

                {/* ── SPECIFIC PAGE ── */}
                {activePage !== 'global' && (
                  <>
                    <div className="studio-panel-header">
                      <span>{currentPage?.label}{sectionOnly ? '' : ' Overrides'}</span>
                      <SaveBtn id={`page-${activePage}`} onClick={saveCurrentPage} />
                    </div>
                    {sectionOnly ? (
                      <p className="studio-hint">This is a section of the homepage. Its colors and fonts follow the Home page and Global Brand settings.</p>
                    ) : (
                      <div className="studio-subtabs">
                        <button className={`studio-subtab${subTab==='colors'?' active':''}`}     onClick={() => setPageSubTab('colors')}>Colors</button>
                        <button className={`studio-subtab${subTab==='typography'?' active':''}`} onClick={() => setPageSubTab('typography')}>Typography</button>
                        <button className={`studio-subtab${subTab==='content'?' active':''}`}    onClick={() => setPageSubTab('content')}>Content</button>
                      </div>
                    )}

                    {subTab === 'colors' && (
                      <div className="studio-color-list">
                        <p className="studio-hint">Empty colors follow the Global Brand palette. Set one to override it on this page only.</p>
                        {PAGE_COLOR_CONTROLS.map(ctrl => {
                          const own = current.colors[ctrl.key];
                          const inherited = isHex(colors[ctrl.cssVar]) ? colors[ctrl.cssVar] : '#000000';
                          return (
                          <div key={ctrl.key} className="studio-color-row">
                            <label className="studio-color-label">{ctrl.label}{own ? '' : ' (global)'}</label>
                            <div className="studio-color-inputs">
                              <input type="color" aria-label={ctrl.label} value={isHex(own) && own.length === 7 ? own : inherited} onChange={e => updatePageColor(ctrl.key, e.target.value)} className="studio-color-picker" />
                              <input type="text" aria-label={`${ctrl.label} hex`} placeholder={inherited} value={own ?? ''} onChange={e => { if (/^#[0-9A-Fa-f]{0,6}$/.test(e.target.value)) updatePageColor(ctrl.key, e.target.value); }} className="studio-color-hex" />
                              {own && (
                                <button type="button" className="cd-scale-reset" title="Use the global color" aria-label={`Reset ${ctrl.label} to the global color`} onClick={() => updatePageColor(ctrl.key, '')}>
                                  <RotateCcw size={10} />
                                </button>
                              )}
                            </div>
                          </div>
                          );
                        })}
                      </div>
                    )}

                    {subTab === 'typography' && (
                      <div className="studio-typography-list">
                        <div className="studio-type-group">
                          <label className="studio-color-label">Tipografía de encabezado</label>
                          <div className="studio-font-options">
                            {FONT_OPTIONS.map(f => (
                              <button key={f.id} className={`studio-font-btn${typo(current, 'headingFont')===f.id?' active':''}`} style={{ fontFamily: f.value || undefined }} onClick={() => updatePageTypography('headingFont', f.id)}>{f.label}</button>
                            ))}
                          </div>
                          {current.typography.headingFont === 'custom' && (
                            <div style={{ marginTop: '0.5rem' }}>
                              <input
                                type="text"
                                className="studio-input"
                                style={{ margin: 0 }}
                                placeholder="Nombre de Google Font, ej. Lato"
                                value={current.typography.headingFontCustomName ?? ''}
                                onChange={e => updatePageTypography('headingFontCustomName', e.target.value)}
                              />
                              {isFontName(current.typography.headingFontCustomName) && (
                                <>
                                  <link rel="stylesheet" href={googleFontHref(current.typography.headingFontCustomName)} />
                                  <p style={{ fontFamily: `'${current.typography.headingFontCustomName.trim()}', serif`, fontSize: '1.1rem', margin: '0.4rem 0 0' }}>Aa Bb Cc 123</p>
                                </>
                              )}
                              <p style={{ fontFamily: 'var(--font-montserrat)', fontSize: '0.68rem', color: 'var(--makay-mauve)', margin: '0.35rem 0 0' }}>
                                Ingresa el nombre exacto de Google Fonts
                              </p>
                            </div>
                          )}
                        </div>
                        <div className="studio-type-group">
                          <label className="studio-color-label">Heading Size</label>
                          <div className="studio-scale-options">
                            {SCALE_OPTIONS.map(s => (
                              <button key={s.id} className={`studio-scale-btn${typo(current, 'headingScale')===s.id?' active':''}`} onClick={() => updatePageTypography('headingScale', s.id)}>{s.label}</button>
                            ))}
                          </div>
                        </div>
                        <div className="studio-type-group">
                          <label className="studio-color-label">Body Size</label>
                          <div className="studio-scale-options">
                            {BODY_SIZE_OPTIONS.map(s => (
                              <button key={s.id} className={`studio-scale-btn${typo(current, 'bodySize')===s.id?' active':''}`} onClick={() => updatePageTypography('bodySize', s.id)}>{s.label}</button>
                            ))}
                          </div>
                        </div>
                        <div className="studio-type-group">
                          <label className="studio-color-label">Letter Spacing</label>
                          <div className="studio-scale-options">
                            {LETTER_SPACING_OPTIONS.map(s => (
                              <button key={s.id} className={`studio-scale-btn${typo(current, 'letterSpacing')===s.id?' active':''}`} onClick={() => updatePageTypography('letterSpacing', s.id)}>{s.label}</button>
                            ))}
                          </div>
                        </div>
                      </div>
                    )}

                    {subTab === 'content' && (
                      <div className="studio-content-list">
                        <div className="studio-lang-toggle" role="group" aria-label="Language">
                          {([['all','Both languages'],['es','Español only'],['en','English only']] as const).map(([id,label]) => (
                            <button key={id} className={`studio-scale-btn${contentLang===id?' active':''}`} onClick={() => setContentLang(id)}>{label}</button>
                          ))}
                        </div>
                        <p className="studio-hint">
                          {contentLang === 'all'
                            ? 'Text here shows in both languages unless a language-specific version exists. Leave a field empty to use the default translation.'
                            : `Editing the ${contentLang === 'es' ? 'Spanish' : 'English'} version. It overrides the "both languages" text for ${contentLang === 'es' ? 'Spanish' : 'English'} visitors.`}
                        </p>

                        {activePage === 'home' && (
                          <details className="studio-hero-style" open>
                            <summary>Hero title style</summary>
                            <div className="studio-hero-grid">
                              <label className="studio-color-label">Max size <span>{heroVal('size')} rem</span>
                                <input type="range" min={2.5} max={9} step={0.25} value={heroVal('size')} onChange={e => setHeroVal('size', e.target.value)} />
                              </label>
                              <label className="studio-color-label">Weight <span>{heroVal('weight')}</span>
                                <input type="range" min={400} max={900} step={100} value={heroVal('weight')} onChange={e => setHeroVal('weight', e.target.value)} />
                              </label>
                              <label className="studio-color-label">Opacity <span>{heroVal('opacity')}%</span>
                                <input type="range" min={10} max={100} step={5} value={heroVal('opacity')} onChange={e => setHeroVal('opacity', e.target.value)} />
                              </label>
                              <label className="studio-color-label">Letter spacing <span>{heroVal('tracking')} em</span>
                                <input type="range" min={-0.05} max={0.3} step={0.01} value={heroVal('tracking')} onChange={e => setHeroVal('tracking', e.target.value)} />
                              </label>
                              <label className="studio-color-label">Background overlay <span>{heroVal('overlay')}%</span>
                                <input type="range" min={0} max={80} step={5} value={heroVal('overlay')} onChange={e => setHeroVal('overlay', e.target.value)} />
                              </label>
                              <div className="studio-hero-toggles">
                                {([['italic','Italic'],['uppercase','Uppercase'],['shadow','Shadow'],['gradient','Gradient']] as const).map(([k,label]) => (
                                  <button key={k} className={`studio-scale-btn${heroVal(k)==='1'?' active':''}`} onClick={() => setHeroVal(k, heroVal(k)==='1' ? '0' : '1')} aria-pressed={heroVal(k)==='1'}>{label}</button>
                                ))}
                              </div>
                              {heroVal('gradient') === '1' ? (
                                <>
                                  <label className="studio-color-label">Gradient from <input type="color" value={heroVal('gradientFrom')} onChange={e => setHeroVal('gradientFrom', e.target.value)} /></label>
                                  <label className="studio-color-label">Gradient to <input type="color" value={heroVal('gradientTo')} onChange={e => setHeroVal('gradientTo', e.target.value)} /></label>
                                  <label className="studio-color-label">Angle <span>{heroVal('gradientAngle')}°</span>
                                    <input type="range" min={0} max={360} step={5} value={heroVal('gradientAngle')} onChange={e => setHeroVal('gradientAngle', e.target.value)} />
                                  </label>
                                </>
                              ) : (
                                <label className="studio-color-label">Title color <input type="color" value={heroVal('color')} onChange={e => setHeroVal('color', e.target.value)} /></label>
                              )}
                              <label className="studio-color-label">Subtitle color <input type="color" value={heroVal('subtitleColor')} onChange={e => setHeroVal('subtitleColor', e.target.value)} /></label>
                              <label className="studio-color-label studio-hero-wide">Button link
                                <input type="text" className="studio-input" placeholder="/reservations" value={heroStyle[HERO_KEYS.ctaHref] ?? ''} onChange={e => setHeroVal('ctaHref', e.target.value)} />
                              </label>
                              <button className="studio-scale-btn studio-hero-wide" onClick={() => setHeroStyle(Object.fromEntries(Object.values(HERO_KEYS).map(k => [k, ''])))}>Reset hero style</button>
                            </div>
                          </details>
                        )}

                        {(CONTENT_FIELDS[activePage] ?? []).map(field => {
                          const neutral = field.type === 'image' || field.type === 'video';
                          const key = neutral ? field.key : field.key + langSuffix;
                          const ph = langSuffix ? (current.content[field.key] || field.placeholder) : field.placeholder;
                          return (
                          <div key={field.key} className="studio-content-field">
                            <label className="studio-color-label">{field.label}{!neutral && langSuffix ? ` (${contentLang.toUpperCase()})` : ''}</label>
                            {field.type === 'textarea' ? (
                              <textarea className="studio-textarea" rows={2} placeholder={ph}
                                value={current.content[key]??''} onChange={e => updatePageContent(key, e.target.value)} />
                            ) : field.type === 'video' ? (
                              <MediaUpload
                                value={current.content[field.key]??''}
                                onChange={url => updatePageContent(field.key, url)}
                              />
                            ) : field.type === 'image' ? (
                              <ImageUpload
                                value={current.content[field.key]??''}
                                onChange={url => updatePageContent(field.key, url)}
                              />
                            ) : (
                              <input type="text" className="studio-input" placeholder={ph}
                                value={current.content[key]??''} onChange={e => updatePageContent(key, e.target.value)} />
                            )}
                          </div>
                          );
                        })}
                        {!(CONTENT_FIELDS[activePage]?.length) && (
                          <p className="studio-hint">No content fields for this page.</p>
                        )}
                      </div>
                    )}
                  </>
                )}
              </div>
            </div>

            {/* Right: preview */}
            <div className="studio-preview">
              <div className="studio-preview-bar">
                <button className="studio-panel-toggle" onClick={() => setPanelCollapsed(c => !c)} title={panelCollapsed ? 'Show panel' : 'Hide panel'}>
                  {panelCollapsed ? <PanelLeftOpen size={14} /> : <PanelLeftClose size={14} />}
                </button>
                <span className="studio-preview-label">Live Preview</span>
                {activePage === 'global'
                  ? <span className="studio-preview-url">color palette</span>
                  : <span className="studio-preview-url">{previewSrc}</span>}
              </div>
              <div className="studio-iframe-wrap">
                {activePage === 'global' ? (
                  <BrandColorPreview colors={colors} />
                ) : (
                  <iframe
                    key={`pages-${activePage}`}
                    ref={iframeRef}
                    src={previewSrc}
                    className="studio-iframe"
                    onLoad={() => setIframeReady(true)}
                    title="Storefront Preview"
                  />
                )}
              </div>
            </div>
          </>
        )}

        {/* ── CARD TAB ──────────────────────────────────────────────── */}
        {section === 'card' && (
          <>
            {/* Left: card controls */}
            <div className="studio-controls" data-lenis-prevent>
              <div className="studio-panel">
                <div className="studio-panel-header">
                  <span>Tarjeta de Membresía</span>
                  <div style={{ display:'flex', gap:'0.4rem' }}>
                    <button className="studio-reset-btn" style={{ margin:0 }} onClick={() => { setCardLayout(DEFAULT_CARD_LAYOUT); setCardColors(DEFAULT_CARD_COLORS); }}>
                      <RotateCcw size={12} /> Reset
                    </button>
                    <SaveBtn id="card" onClick={saveCard} />
                  </div>
                </div>

                {/* Template selector */}
                <div style={{ padding: '0.75rem', borderBottom: '1px solid var(--makay-sand-cream)' }}>
                  <p style={{ fontFamily: 'var(--font-montserrat)', fontSize: '0.7rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--makay-mauve)', margin: '0 0 0.5rem' }}>Plantilla</p>
                  <div style={{ display: 'flex', gap: '0.5rem' }}>
                    {Object.entries(CARD_TEMPLATES).map(([key, tmpl]) => (
                      <button
                        key={key}
                        onClick={() => { setCardLayout(tmpl.layout); setCardColors(tmpl.colors); }}
                        style={{ flex: 1, padding: '0.5rem 0.4rem', border: '1.5px solid var(--makay-sand-cream)', borderRadius: 8, background: '#fff', cursor: 'pointer', fontFamily: 'var(--font-montserrat)', fontSize: '0.72rem', fontWeight: 600, color: 'var(--makay-dark-navy)', transition: 'border-color 0.15s' }}
                        onMouseEnter={e => { (e.currentTarget as HTMLButtonElement).style.borderColor = 'var(--makay-peachy-rose)'; }}
                        onMouseLeave={e => { (e.currentTarget as HTMLButtonElement).style.borderColor = 'var(--makay-sand-cream)'; }}
                      >
                        <div style={{ width: '100%', height: 20, borderRadius: 4, marginBottom: 4, background: `linear-gradient(135deg, ${tmpl.colors.bg_from}, ${tmpl.colors.bg_to})`, border: '1px solid rgba(0,0,0,0.08)' }} />
                        {tmpl.label}
                      </button>
                    ))}
                  </div>
                </div>

                <p className="studio-hint" style={{ margin: '0.625rem 0.75rem' }}>Haz clic para seleccionar · Arrastra para mover · Usa el control de tamaño para escalar.</p>

                {/* Element list */}
                <div className="cd-element-list" style={{ marginBottom:'1.25rem' }}>
                  {(Object.keys(CARD_ELEMENT_LABELS) as Array<keyof CardLayout>).map(key => {
                    const isCustom = key.startsWith('custom');
                    const pos = cardLayout[key];
                    if (!pos) return null;
                    return (
                      <div key={key}>
                        <div
                          className={`cd-element-row${activeCardEl === key ? ' active' : ''}`}
                          onClick={() => setActiveCardEl(activeCardEl === key ? null : key)}
                        >
                          <span className="cd-element-name">{CARD_ELEMENT_LABELS[key]}</span>
                          <div className="cd-element-pos">
                            {Math.round(pos.x)}%, {Math.round(pos.y)}%
                          </div>
                          <button
                            className="cd-vis-btn"
                            onClick={e => { e.stopPropagation(); setCardLayout(l => ({ ...l, [key]: { ...l[key], visible: !l[key].visible } })); }}
                            title={pos.visible ? 'Ocultar' : 'Mostrar'}
                          >
                            {pos.visible ? <Eye size={14} /> : <EyeOff size={14} />}
                          </button>
                        </div>

                        {/* Expanded controls when selected */}
                        {activeCardEl === key && (
                          <>
                            <div className="cd-scale-row">
                              <span className="cd-scale-label">Tamaño</span>
                              <input
                                type="range" min={0.4} max={2.8} step={0.05}
                                value={pos.scale ?? 1}
                                onChange={e => setCardLayout(l => ({ ...l, [key]: { ...l[key], scale: Number(e.target.value) } }))}
                                className="cd-scale-slider"
                              />
                              <span className="cd-scale-val">{((pos.scale ?? 1) * 100).toFixed(0)}%</span>
                              <button
                                className="cd-scale-reset"
                                onClick={() => setCardLayout(l => ({ ...l, [key]: { ...l[key], scale: 1 } }))}
                                title="Restablecer tamaño"
                              >
                                <RotateCcw size={10} />
                              </button>
                            </div>
                            {/* Custom text input */}
                            {isCustom && (
                              <div style={{ padding: '0.4rem 0.75rem 0.65rem 1.25rem', background: 'rgba(212,165,116,0.04)', borderBottom: '1px solid var(--makay-sand-cream)' }}>
                                <input
                                  type="text"
                                  className="studio-input"
                                  style={{ margin: 0, fontSize: '0.78rem' }}
                                  placeholder="Escribe el texto aquí…"
                                  value={pos.text ?? ''}
                                  onChange={e => setCardLayout(l => ({ ...l, [key]: { ...l[key], text: e.target.value } }))}
                                />
                              </div>
                            )}
                          </>
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* Card colors */}
                <div className="studio-panel-header" style={{ marginTop:'0.5rem' }}>
                  <span>Card Colors</span>
                </div>
                <div className="cd-color-grid">
                  {[
                    { label:'Background start', key:'bg_from' as keyof CardColors },
                    { label:'Background end',   key:'bg_to'   as keyof CardColors },
                    { label:'Text',             key:'text'    as keyof CardColors },
                    { label:'Accent',           key:'accent'  as keyof CardColors },
                  ].map(({ label, key }) => (
                    <div key={key} className="studio-color-row">
                      <label className="studio-color-label">{label}</label>
                      <div className="studio-color-inputs">
                        <input type="color" className="studio-color-picker"
                          value={cardColors[key] as string}
                          onChange={e => setCardColors(c => ({ ...c, [key]: e.target.value }))} />
                        <input type="text" className="studio-color-hex"
                          value={cardColors[key] as string}
                          onChange={e => { if (/^#[0-9A-Fa-f]{0,6}$/.test(e.target.value)) setCardColors(c => ({ ...c, [key]: e.target.value })); }} />
                      </div>
                    </div>
                  ))}
                  <div className="studio-color-row">
                    <label className="studio-color-label">Gradient angle</label>
                    <div className="cd-angle-wrap">
                      <input type="range" min={0} max={360} value={cardColors.bg_angle}
                        onChange={e => setCardColors(c => ({ ...c, bg_angle: Number(e.target.value) }))}
                        className="cd-angle-slider" />
                      <span className="cd-angle-val">{cardColors.bg_angle}°</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Right: card canvas (large) */}
            <div className="studio-preview studio-card-canvas-area">
              <div className="studio-preview-bar">
                <button className="studio-panel-toggle" onClick={() => setPanelCollapsed(c => !c)} title={panelCollapsed ? 'Show panel' : 'Hide panel'}>
                  {panelCollapsed ? <PanelLeftOpen size={14} /> : <PanelLeftClose size={14} />}
                </button>
                <span className="studio-preview-label">Card Preview</span>
                <span className="studio-preview-url">drag elements to reposition</span>
              </div>
              <div className="studio-card-canvas-wrap">
                <div className="studio-card-canvas-inner">
                  <CardCanvas
                    layout={cardLayout}
                    colors={cardColors}
                    activeEl={activeCardEl}
                    onLayoutChange={setCardLayout}
                    onActiveElChange={setActiveCardEl}
                    cardRef={cardRef}
                  />
                </div>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

// ── Brand color preview (right panel for Global tab) ─────────────────────
function BrandColorPreview({ colors }: { colors: Record<string,string> }) {
  const primary   = colors['--makay-peachy-rose']    ?? '#D4A574';
  const secondary = colors['--makay-soft-coral']     ?? '#E8B4A6';
  const pageBg    = colors['--makay-premium-cream']  ?? '#FFF8F0';
  const sectionBg = colors['--makay-sand-cream']     ?? '#F5EFE5';
  const gold      = colors['--makay-warm-gold']      ?? '#D4AF37';
  const text      = colors['--makay-dark-navy']      ?? '#2C2C2C';
  const muted     = colors['--makay-mauve']          ?? '#A89080';

  return (
    <div style={{ height:'100%', overflowY:'auto', background: pageBg }}>
      {/* Fake navbar */}
      <div style={{ background: pageBg, borderBottom:`1px solid ${sectionBg}`, padding:'0.75rem 1.5rem', display:'flex', justifyContent:'space-between', alignItems:'center', position:'sticky', top:0 }}>
        <span style={{ fontWeight:700, fontSize:'0.9rem', color: text }}>makay</span>
        <div style={{ display:'flex', gap:'0.5rem' }}>
          {[primary, secondary, gold].map((c, i) => <div key={i} style={{ width:8, height:8, borderRadius:'50%', background:c }} />)}
        </div>
      </div>
      {/* Fake hero */}
      <div style={{ background:`linear-gradient(135deg, ${primary}33, ${secondary}55)`, padding:'3rem 1.5rem', textAlign:'center' }}>
        <div style={{ fontSize:'1.4rem', fontWeight:700, color: text, marginBottom:'0.5rem' }}>Your Headline Here</div>
        <div style={{ fontSize:'0.8rem', color: muted, marginBottom:'1.25rem' }}>Subtitle text goes here</div>
        <div style={{ display:'inline-block', background: primary, color: pageBg, padding:'0.5rem 1.25rem', borderRadius:6, fontSize:'0.8rem', fontWeight:600 }}>Explore Collection</div>
      </div>
      {/* Color swatches */}
      <div style={{ background: sectionBg, padding:'1.25rem', display:'flex', gap:'0.75rem', justifyContent:'center', flexWrap:'wrap' }}>
        {[
          { c: primary, l: 'Primary' },
          { c: secondary, l: 'Secondary' },
          { c: sectionBg, l: 'Section BG' },
          { c: gold, l: 'Gold' },
          { c: text, l: 'Text' },
          { c: muted, l: 'Muted' },
        ].map(({ c, l }) => (
          <div key={l} style={{ textAlign:'center' }}>
            <div style={{ width:40, height:40, borderRadius:8, background:c, border:`1px solid ${text}22`, marginBottom:'0.3rem' }} />
            <div style={{ fontSize:'0.62rem', color: muted }}>{l}</div>
            <div style={{ fontSize:'0.6rem', color:'#aaa' }}>{c}</div>
          </div>
        ))}
      </div>
      {/* Fake card row */}
      <div style={{ padding:'1.25rem 1rem', display:'flex', gap:'0.75rem' }}>
        {[1,2,3].map(n => (
          <div key={n} style={{ flex:1, background: pageBg, border:`1px solid ${sectionBg}`, borderRadius:8, padding:'0.75rem' }}>
            <div style={{ height:60, background:`linear-gradient(135deg, ${primary}22, ${secondary}33)`, borderRadius:6, marginBottom:'0.5rem' }} />
            <div style={{ height:8, background: text, borderRadius:4, marginBottom:'0.35rem', opacity:0.7 }} />
            <div style={{ height:6, background: muted, borderRadius:4, opacity:0.5 }} />
          </div>
        ))}
      </div>
    </div>
  );
}
