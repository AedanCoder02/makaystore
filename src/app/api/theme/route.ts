import { NextResponse } from 'next/server';
import { getSiteSettings } from '@/lib/siteSettings';

export const revalidate = 0;

export async function GET() {
  return NextResponse.json(await getSiteSettings());
}
