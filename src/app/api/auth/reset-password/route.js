import { NextResponse } from 'next/server';
import {
  createServerPocketBase,
  extractPocketBaseError,
  verifySameOrigin,
} from '@/lib/pocketbase';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function POST(request) {
  if (!verifySameOrigin(request)) {
    return NextResponse.json({ error: 'Invalid request origin.' }, { status: 403 });
  }

  try {
    const body = await request.json();
    const email = String(body?.email ?? '').trim().toLowerCase();

    if (!email || !EMAIL_RE.test(email)) {
      return NextResponse.json(
        { error: 'Please enter a valid email address.' },
        { status: 400 }
      );
    }

    const pb = createServerPocketBase();
    await pb.collection('users').requestPasswordReset(email);

    return NextResponse.json({
      ok: true,
      message:
        'If an account exists for that email address, a password reset link has been sent.',
    });
  } catch (err) {
    const { status, message } = extractPocketBaseError(
      err,
      'Unable to send password reset email right now.'
    );
    if (status === 503) {
      return NextResponse.json({ error: message }, { status: 503 });
    }
    // Non-enumerating confirmation on 4xx
    return NextResponse.json({
      ok: true,
      message:
        'If an account exists for that email address, a password reset link has been sent.',
    });
  }
}
