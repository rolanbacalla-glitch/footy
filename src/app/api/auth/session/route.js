import { NextResponse } from 'next/server';
import {
  createServerPocketBase,
  exportAuthCookie,
  getCurrentUser,
  refreshAuth,
} from '@/lib/pocketbase';

export async function GET(request) {
  const cookieHeader = request.headers.get('cookie') || '';
  const pb = createServerPocketBase(cookieHeader);

  if (!pb.authStore.isValid) {
    return NextResponse.json({ authenticated: false, user: null });
  }

  try {
    await refreshAuth(pb);
    const { user } = getCurrentUser(pb);
    const response = NextResponse.json({ authenticated: true, user });
    response.headers.set('Set-Cookie', exportAuthCookie(pb, request));
    return response;
  } catch (err) {
    const status = Number(err?.status ?? 0);
    // Only clear the session cookie when PocketBase explicitly rejects the token.
    if (status === 401 || status === 403 || status === 404) {
      pb.authStore.clear();
      const response = NextResponse.json({ authenticated: false, user: null });
      response.headers.set('Set-Cookie', exportAuthCookie(pb, request));
      return response;
    }
    const { user } = getCurrentUser(pb);
    return NextResponse.json({ authenticated: Boolean(user), user });
  }
}
