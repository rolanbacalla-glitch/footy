import { NextResponse } from 'next/server';
import {
  createServerPocketBase,
  exportAuthCookie,
  extractPocketBaseError,
  registerUser,
  verifySameOrigin,
} from '@/lib/pocketbase';
import { PREMIER_LEAGUE_MANAGERS } from '@/data/premierLeagueManagers';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function POST(request) {
  if (!verifySameOrigin(request)) {
    return NextResponse.json({ error: 'Invalid request origin.' }, { status: 403 });
  }
  try {
    const body = await request.json();
    const email = String(body?.email ?? '').trim().toLowerCase();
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

    if (!EMAIL_RE.test(email)) {
      return NextResponse.json(
        { error: 'Please enter a valid email address.' },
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
    const { authData, verificationRequired } = await registerUser(pb, {
      email,
      password,
      passwordConfirm,
      name,
      favouriteClub,
    });

    if (verificationRequired || !authData?.record) {
      return NextResponse.json(
        {
          authenticated: false,
          verificationRequired: true,
          message:
            'Account created! Please check your email inbox to verify your address before signing in.',
        },
        { status: 201 }
      );
    }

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
    const { status, code, message } = extractPocketBaseError(
      err,
      'Registration failed.'
    );
    return NextResponse.json({ error: message, code }, { status });
  }
}
