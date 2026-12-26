import { NextResponse } from 'next/server';
import {
  createServerPocketBase,
  exportAuthCookie,
  extractPocketBaseError,
  loginWithPassword,
  verifySameOrigin,
} from '@/lib/pocketbase';

export async function POST(request) {
  if (!verifySameOrigin(request)) {
    return NextResponse.json({ error: 'Invalid request origin.' }, { status: 403 });
  }
  try {
    const body = await request.json();
    const identity = String(body?.identity ?? body?.email ?? '').trim();
    const password = String(body?.password ?? '');

    if (!identity || !password) {
      return NextResponse.json(
        { error: 'Email and password are required.' },
        { status: 400 }
      );
    }

    const pb = createServerPocketBase();
    const authData = await loginWithPassword(pb, identity, password);

    const response = NextResponse.json({
      authenticated: true,
      user: authData.record,
    });
    response.headers.set('Set-Cookie', exportAuthCookie(pb, request));
    return response;
  } catch (err) {
    const { status, code, message } = extractPocketBaseError(
      err,
      'Invalid email or password.'
    );
    return NextResponse.json({ error: message, code }, { status });
  }
}
