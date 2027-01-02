/**
 * @jest-environment node
 */
jest.mock('@clerk/nextjs/server', () => ({ auth: jest.fn(), currentUser: jest.fn() }));
const mockSql: any = jest.fn(() => Promise.resolve([]));
jest.mock('@/lib/db', () => ({ __esModule: true, default: mockSql }));
const mockUpload = jest.fn();
jest.mock('@fal-ai/client', () => ({ fal: { config: jest.fn(), storage: { upload: (f: unknown) => mockUpload(f) } } }));

import { auth, currentUser } from '@clerk/nextjs/server';

function req(file: File | null) {
  const fd = new FormData();
  if (file) fd.append('file', file);
  return { formData: async () => fd } as any;
}
function signIn(meta: Record<string, unknown>) {
  (auth as jest.Mock).mockResolvedValue({ userId: 'user_1' });
  (currentUser as jest.Mock).mockResolvedValue({ publicMetadata: meta });
}

describe('POST /api/admin/upload-image', () => {
  beforeEach(() => jest.clearAllMocks());

  it('stores an image in the database for a studio seller, without fal', async () => {
    signIn({ role: 'seller', permissions: ['studio'] });
    const { POST } = await import('@/app/api/admin/upload-image/route');
    const res = await POST(req(new File([new Uint8Array([1, 2, 3])], 'a.png', { type: 'image/png' })));
    expect(res.status).toBe(200);
    expect((await res.json()).url).toMatch(/^\/api\/media\/[a-f0-9-]{36}$/);
    expect(mockUpload).not.toHaveBeenCalled();
  });

  it('rejects an image over 4 MB', async () => {
    signIn({ role: 'admin' });
    const { POST } = await import('@/app/api/admin/upload-image/route');
    const big = new File([new Uint8Array(4 * 1024 * 1024 + 1)], 'b.jpg', { type: 'image/jpeg' });
    expect((await POST(req(big))).status).toBe(413);
  });

  it('rejects a customer account', async () => {
    signIn({ role: 'customer' });
    const { POST } = await import('@/app/api/admin/upload-image/route');
    expect((await POST(req(null))).status).toBe(403);
  });

  it('explains a rejected fal key for video uploads', async () => {
    process.env.FAL_KEY = 'test';
    signIn({ role: 'admin' });
    mockUpload.mockRejectedValue(Object.assign(new Error('Unauthorized'), { status: 401 }));
    const { POST } = await import('@/app/api/admin/upload-image/route');
    const res = await POST(req(new File([new Uint8Array([1])], 'v.mp4', { type: 'video/mp4' })));
    expect(res.status).toBe(502);
    expect((await res.json()).error).toContain('FAL_KEY');
  });
});
