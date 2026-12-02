import { NextRequest, NextResponse } from 'next/server';
import { buildChatbotCatalog, CHATBOT_SECRET_HEADER, isValidChatbotSecret } from '@/lib/chatbot';

export const dynamic = 'force-dynamic';

// GET — server-to-server: the n8n sales agent loads this before answering.
export async function GET(req: NextRequest) {
  if (!isValidChatbotSecret(req.headers.get(CHATBOT_SECRET_HEADER))) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  try {
    return NextResponse.json(await buildChatbotCatalog());
  } catch (e: any) {
    console.error('[/api/chatbot/catalog]', e?.message);
    return NextResponse.json({ error: 'Failed to build catalog' }, { status: 500 });
  }
}
