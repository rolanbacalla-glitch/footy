import { NextResponse } from 'next/server';
import {
  createServerPocketBase,
  exportAuthCookie,
  logout,
  verifySameOrigin,
} from '@/lib/pocketbase';

export async function POST(request) {
  if (!verifySameOrigin(request)) {
    return NextResponse.json({ error: 'Invalid request origin.' }, { status: 403 });
  }
  const cookieHeader = request.headers.get('cookie') || '';
  const pb = createServerPocketBase(cookieHeader);
  logout(pb);

  const response = NextResponse.json({ authenticated: false, user: null });
  response.headers.set('Set-Cookie', exportAuthCookie(pb, request));
  return response;
}
