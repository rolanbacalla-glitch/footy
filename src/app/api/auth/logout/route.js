import { NextResponse } from 'next/server';
import {
  createServerPocketBase,
  exportAuthCookie,
  logout,
} from '@/lib/pocketbase';

export async function POST(request) {
  const cookieHeader = request.headers.get('cookie') || '';
  const pb = createServerPocketBase(cookieHeader);
  logout(pb);

  const response = NextResponse.json({ authenticated: false, user: null });
  response.headers.set('Set-Cookie', exportAuthCookie(pb));
  return response;
}
