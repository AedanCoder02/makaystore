import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@clerk/nextjs/server';
import { CHATBOT_SECRET_HEADER, chatbotEnabled } from '@/lib/chatbot';
import { getMemberDiscountPercent } from '@/lib/membership';
import { STORE_LOCATION } from '@/lib/location';

export const dynamic = 'force-dynamic';

const MAX_MESSAGE = 1000;
const hits = new Map<string, number[]>();

/**
 * Best-effort per-instance limit so one visitor can't drain the model budget.
 * Checked per session and per IP, so rotating session ids doesn't bypass it.
 */
function rateLimited(key: string, max: number, windowMs: number): boolean {
  const now = Date.now();
  const recent = (hits.get(key) ?? []).filter(t => now - t < windowMs);
  recent.push(now);
  hits.set(key, recent);
  if (hits.size > 5000) hits.clear();
  return recent.length > max;
}

/** Only the site's own pages may call this route. */
function sameOrigin(req: NextRequest): boolean {
  const origin = req.headers.get('origin');
  if (!origin) return false;
  try {
    return new URL(origin).host === req.headers.get('host');
  } catch {
    return false;
  }
}

/** Strips control characters (except newlines/tabs) that can hide instructions. */
function cleanText(s: string): string {
  return s.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u200B-\u200F\u202A-\u202E\u2060-\u2064\uFEFF]/g, '');
}

// POST — storefront chat widget -> n8n sales agent. Keeps the n8n URL and secret server-side.
export async function POST(req: NextRequest) {
  if (!chatbotEnabled()) return NextResponse.json({ error: 'Chat unavailable' }, { status: 503 });

  if (!sameOrigin(req)) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });

  let body: any;
  try { body = await req.json(); } catch { return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 }); }

  const message = typeof body?.message === 'string' ? cleanText(body.message).trim().slice(0, MAX_MESSAGE) : '';
  const sessionId = typeof body?.sessionId === 'string' && /^[\w-]{8,64}$/.test(body.sessionId) ? body.sessionId : '';
  if (!message || !sessionId) return NextResponse.json({ error: 'message and sessionId required' }, { status: 400 });

  const ip = req.headers.get('x-real-ip') || req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
  if (rateLimited(`s:${sessionId}`, 15, 60_000) || rateLimited(`ip:${ip}`, 60, 10 * 60_000)) {
    return NextResponse.json({ error: 'Too many messages' }, { status: 429 });
  }

  const { userId } = await auth();
  const memberDiscountPercent = userId ? await getMemberDiscountPercent(userId).catch(() => 0) : 0;

  try {
    const res = await fetch(process.env.N8N_CHAT_WEBHOOK_URL!, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        [CHATBOT_SECRET_HEADER]: process.env.CHATBOT_SHARED_SECRET!,
      },
      body: JSON.stringify({
        sessionId,
        message,
        locale: body?.locale === 'en' ? 'en' : 'es',
        // Goes into the agent's system prompt, so only a plain path is allowed.
        page: typeof body?.page === 'string' && /^\/[\w\-/]{0,120}$/.test(body.page) ? body.page : '/',
        location: STORE_LOCATION,
        signedIn: !!userId,
        memberDiscountPercent,
      }),
      signal: AbortSignal.timeout(45_000),
    });
    if (!res.ok) {
      console.error('[/api/chatbot] n8n responded', res.status);
      return NextResponse.json({ error: 'Chat failed' }, { status: 502 });
    }
    const data = await res.json().catch(() => null);
    const reply = typeof data?.reply === 'string' ? data.reply
      : typeof data?.output === 'string' ? data.output : '';
    if (!reply) return NextResponse.json({ error: 'Empty reply' }, { status: 502 });
    return NextResponse.json({ reply: reply.slice(0, 4000) });
  } catch (e: any) {
    console.error('[/api/chatbot]', e?.name, e?.message);
    return NextResponse.json({ error: 'Chat failed' }, { status: 502 });
  }
}
