import { NextResponse } from 'next/server';
import {
  createServerPocketBase,
  exportAuthCookie,
  registerUser,
} from '@/lib/pocketbase';

export async function POST(request) {
  try {
    const body = await request.json();
    const email = (body?.email ?? '').trim();
    const password = body?.password ?? '';
    const passwordConfirm = body?.passwordConfirm ?? password;
    const name = body?.name?.trim();

    if (!email || !password) {
      return NextResponse.json(
        { error: 'Email and password are required.' },
        { status: 400 }
      );
    }

    if (password !== passwordConfirm) {
      return NextResponse.json(
        { error: 'Passwords do not match.' },
        { status: 400 }
      );
    }

    const pb = createServerPocketBase();
    const { authData } = await registerUser(pb, {
      email,
      password,
      passwordConfirm,
      name,
    });

    const response = NextResponse.json(
      {
        authenticated: true,
        user: authData.record,
      },
      { status: 201 }
    );
    response.headers.set('Set-Cookie', exportAuthCookie(pb));
    return response;
  } catch (err) {
    const status = err?.status && err.status >= 400 ? err.status : 400;
    return NextResponse.json(
      { error: err?.message || 'Registration failed.' },
      { status }
    );
  }
}
