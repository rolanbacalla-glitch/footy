import { NextResponse } from 'next/server';
import {
  createServerPocketBase,
  exportAuthCookie,
  loginWithPassword,
} from '@/lib/pocketbase';

export async function POST(request) {
  try {
    const body = await request.json();
    const identity = (body?.identity ?? body?.email ?? '').trim();
    const password = body?.password ?? '';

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
    response.headers.set('Set-Cookie', exportAuthCookie(pb));
    return response;
  } catch (err) {
    const status = err?.status && err.status >= 400 ? err.status : 401;
    return NextResponse.json(
      { error: err?.message || 'Invalid credentials.' },
      { status }
    );
  }
}
