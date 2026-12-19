import { NextResponse } from 'next/server';
import {
  createServerPocketBase,
  exportAuthCookie,
  registerUser,
  verifySameOrigin,
} from '@/lib/pocketbase';
import { PREMIER_LEAGUE_MANAGERS } from '@/data/premierLeagueManagers';

export async function POST(request) {
  if (!verifySameOrigin(request)) {
    return NextResponse.json({ error: 'Invalid request origin.' }, { status: 403 });
  }
  try {
    const body = await request.json();
    const email = String(body?.email ?? '').trim();
    const password = String(body?.password ?? '');
    const passwordConfirm = String(body?.passwordConfirm ?? password);
    const name = body?.name ? String(body.name).trim().slice(0, 80) : undefined;
    const rawClub = String(body?.favourite_club ?? body?.favouriteClub ?? '').trim();
    const favouriteClub = PREMIER_LEAGUE_MANAGERS[rawClub] ? rawClub : undefined;

    if (!email || !password) {
      return NextResponse.json(
        { error: 'Email and password are required.' },
        { status: 400 }
      );
    }

    if (password.length < 8) {
      return NextResponse.json(
        { error: 'Password must be at least 8 characters long.' },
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
      favouriteClub,
    });

    const response = NextResponse.json(
      {
        authenticated: true,
        user: authData.record,
      },
      { status: 201 }
    );
    response.headers.set('Set-Cookie', exportAuthCookie(pb, request));
    return response;
  } catch (err) {
    const status = err?.status && err.status >= 400 ? err.status : 400;
    return NextResponse.json(
      { error: err?.message || 'Registration failed.' },
      { status }
    );
  }
}
