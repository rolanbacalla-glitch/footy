import { NextResponse } from 'next/server';
import {
  createServerPocketBase,
  exportAuthCookie,
  extractPocketBaseError,
  getCurrentUser,
  refreshAuth,
  verifySameOrigin,
} from '@/lib/pocketbase';

export async function POST(request) {
  if (!verifySameOrigin(request)) {
    return NextResponse.json({ error: 'Invalid request origin.' }, { status: 403 });
  }

  try {
    const body = await request.json();
    const token = String(body?.token ?? '').trim();

    if (!token) {
      return NextResponse.json(
        { error: 'OAuth token is required.' },
        { status: 400 }
      );
    }

    const pb = createServerPocketBase();
    pb.authStore.save(token, null);

    if (!pb.authStore.isValid) {
      return NextResponse.json(
        { error: 'Invalid or expired authentication token.' },
        { status: 401 }
      );
    }

    // Verify token cryptographically against PocketBase and fetch canonical user record
    await refreshAuth(pb);
    const { user } = getCurrentUser(pb);

    if (!user?.id) {
      return NextResponse.json(
        { error: 'Unable to verify user session.' },
        { status: 401 }
      );
    }

    const response = NextResponse.json({
      authenticated: true,
      user,
    });
    response.headers.set('Set-Cookie', exportAuthCookie(pb, request));
    return response;
  } catch (err) {
    const { status, code, message } = extractPocketBaseError(
      err,
      'Google sign-in could not be verified.'
    );
    return NextResponse.json({ error: message, code }, { status });
  }
}
