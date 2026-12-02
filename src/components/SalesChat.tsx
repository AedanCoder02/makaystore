'use client';

import { Fragment, useEffect, useRef, useState, type ReactNode } from 'react';
import { usePathname } from 'next/navigation';
import Link from 'next/link';
import { useLocale, useTranslations } from 'next-intl';
import { MessageCircle, Send, X } from 'lucide-react';

interface ChatMessage {
  role: 'user' | 'bot';
  text: string;
}

const STORAGE_KEY = 'makay_sales_chat';
const HIDDEN_PREFIXES = ['/admin', '/seller', '/supervisor', '/worker', '/sign-in', '/sign-up', '/neon-auth'];

function newSessionId(): string {
  try { return crypto.randomUUID(); } catch { return `s-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`; }
}

/** Renders **bold**, [label](url) and bare URLs. Same-site links navigate client-side. */
function renderRich(text: string): ReactNode[] {
  const out: ReactNode[] = [];
  const pattern = /\*\*([^*]+)\*\*|\[([^\]]+)\]\(([^)\s]+)\)|(https?:\/\/[^\s)]+)/g;
  let last = 0;
  let m: RegExpExecArray | null;
  let i = 0;
  while ((m = pattern.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index));
    if (m[1]) {
      out.push(<strong key={i++}>{m[1]}</strong>);
    } else {
      const href = m[3] ?? m[4];
      const label = m[2] ?? m[4];
      out.push(<ChatLink key={i++} href={href}>{label}</ChatLink>);
    }
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

function ChatLink({ href, children }: { href: string; children: ReactNode }) {
  let internal: string | null = null;
  if (href.startsWith('/')) internal = href;
  else if (typeof window !== 'undefined') {
    try {
      const u = new URL(href);
      if (u.host === window.location.host) {
        internal = `${u.pathname}${u.search}${u.hash}`;
      }
    } catch { /* not a URL */ }
  }
  if (internal && !internal.startsWith('//')) return <Link href={internal} className="sc-link">{children}</Link>;
  // Bot replies only link to this site; anything else stays plain text so a
  // manipulated reply can't hand shoppers a phishing link.
  return <>{children}</>;
}

export default function SalesChat() {
  const t = useTranslations('chatbot');
  const locale = useLocale();
  const pathname = usePathname() ?? '/';
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [sessionId, setSessionId] = useState('');
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  // Restore the conversation for this tab.
  useEffect(() => {
    try {
      const saved = JSON.parse(sessionStorage.getItem(STORAGE_KEY) ?? 'null');
      if (saved?.sessionId) {
        setSessionId(saved.sessionId);
        setMessages(Array.isArray(saved.messages) ? saved.messages.slice(-40) : []);
        return;
      }
    } catch { /* storage unavailable */ }
    setSessionId(newSessionId());
  }, []);

  useEffect(() => {
    if (!sessionId) return;
    try { sessionStorage.setItem(STORAGE_KEY, JSON.stringify({ sessionId, messages: messages.slice(-40) })); } catch {}
  }, [sessionId, messages]);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: 'smooth' });
  }, [messages, sending, open]);

  useEffect(() => {
    if (open) setTimeout(() => inputRef.current?.focus(), 380);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  if (HIDDEN_PREFIXES.some(p => pathname.startsWith(p))) return null;

  async function send(text: string) {
    const message = text.trim();
    if (!message || sending || !sessionId) return;
    setError('');
    setInput('');
    setMessages(prev => [...prev, { role: 'user', text: message }]);
    setSending(true);
    try {
      const res = await fetch('/api/chatbot', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message, sessionId, locale, page: pathname }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || typeof data?.reply !== 'string') {
        setError(res.status === 429 ? t('tooMany') : t('error'));
        return;
      }
      setMessages(prev => [...prev, { role: 'bot', text: data.reply }]);
    } catch {
      setError(t('error'));
    } finally {
      setSending(false);
    }
  }

  function reset() {
    setMessages([]);
    setError('');
    setSessionId(newSessionId());
  }

  const suggestions = [t('suggestMembership'), t('suggestEvents'), t('suggestReserve'), t('suggestPay')];

  return (
    <div className={`sc-root${open ? ' sc-open' : ''}`}>
      <section className="sc-panel" role="dialog" aria-label={t('title')} aria-hidden={!open}>
        <header className="sc-head">
          <div className="sc-head-waves" aria-hidden />
          <div className="sc-head-text">
            <span className="sc-eyebrow">Makay Beach Club</span>
            <h2 className="sc-title">{t('title')}</h2>
            <span className="sc-status"><i />{t('status')}</span>
          </div>
          <div className="sc-head-actions">
            {messages.length > 0 && (
              <button type="button" className="sc-reset" onClick={reset}>{t('newChat')}</button>
            )}
            <button type="button" className="sc-close" onClick={() => setOpen(false)} aria-label={t('close')}>
              <X size={18} />
            </button>
          </div>
        </header>

        <div className="sc-list" ref={listRef} aria-live="polite">
          <div className="sc-msg sc-bot" style={{ ['--i' as string]: 0 }}>
            <p>{t('greeting')}</p>
          </div>
          {messages.length === 0 && (
            <div className="sc-chips">
              {suggestions.map((s, i) => (
                <button key={s} type="button" className="sc-chip" style={{ ['--i' as string]: i }} onClick={() => send(s)}>
                  {s}
                </button>
              ))}
            </div>
          )}
          {messages.map((m, i) => (
            <div key={i} className={`sc-msg sc-${m.role}`}>
              <p>
                {m.text.split('\n').map((line, j, arr) => (
                  <Fragment key={j}>
                    {m.role === 'bot' ? renderRich(line) : line}
                    {j < arr.length - 1 && <br />}
                  </Fragment>
                ))}
              </p>
            </div>
          ))}
          {sending && (
            <div className="sc-msg sc-bot sc-typing" aria-label={t('typing')}>
              <span /><span /><span />
            </div>
          )}
          {error && <p className="sc-error">{error}</p>}
        </div>

        <form
          className="sc-form"
          onSubmit={e => { e.preventDefault(); send(input); }}
        >
          <textarea
            ref={inputRef}
            value={input}
            rows={1}
            maxLength={1000}
            placeholder={t('placeholder')}
            onChange={e => setInput(e.target.value)}
            onKeyDown={e => {
              if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(input); }
            }}
          />
          <button type="submit" disabled={!input.trim() || sending} aria-label={t('send')}>
            <Send size={17} />
          </button>
        </form>
        <p className="sc-disclaimer">
          {t('disclaimer')} <Link href="/legal/privacy">{t('privacy')}</Link>
        </p>
      </section>

      <button
        type="button"
        className="sc-launcher"
        onClick={() => setOpen(o => !o)}
        aria-label={open ? t('close') : t('open')}
        aria-expanded={open}
      >
        <span className="sc-ring" aria-hidden />
        <span className="sc-ring sc-ring-2" aria-hidden />
        <span className="sc-launcher-icon sc-icon-chat"><MessageCircle size={24} /></span>
        <span className="sc-launcher-icon sc-icon-close"><X size={24} /></span>
      </button>
    </div>
  );
}
