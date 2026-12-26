import { NextResponse } from 'next/server';
import {
  createServerPocketBase,
  exportAuthCookie,
  extractPocketBaseError,
  refreshAuth,
  verifySameOrigin,
} from '@/lib/pocketbase';
import { PREMIER_LEAGUE_MANAGERS } from '@/data/premierLeagueManagers';

export async function PATCH(request) {
  if (!verifySameOrigin(request)) {
    return NextResponse.json({ error: 'Invalid request origin.' }, { status: 403 });
  }

  const cookieHeader = request.headers.get('cookie') || '';
  const pb = createServerPocketBase(cookieHeader);

  if (!pb.authStore.isValid) {
    return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  }

  try {
    const body = await request.json();
    const clubId = String(body?.favourite_club ?? body?.favouriteClub ?? '').trim();

    if (!PREMIER_LEAGUE_MANAGERS[clubId]) {
      return NextResponse.json({ error: 'Invalid club selection.' }, { status: 400 });
    }

    const refreshed = await refreshAuth(pb);
    const userId = refreshed?.record?.id || pb.authStore.record?.id;
    if (!userId) {
      return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
    }

    const updated = await pb.collection('users').update(userId, {
      favourite_club: clubId,
    });

    pb.authStore.save(pb.authStore.token, updated);

    const response = NextResponse.json({ ok: true, user: updated });
    response.headers.set('Set-Cookie', exportAuthCookie(pb, request));
    return response;
  } catch (err) {
    const { status, message } = extractPocketBaseError(
      err,
      'Unable to update club preference.'
    );
    return NextResponse.json({ error: message }, { status });
  }
}
