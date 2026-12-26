import { NextResponse } from 'next/server';
import { createServerPocketBase } from '@/lib/pocketbase';

export async function GET() {
  try {
    const pb = createServerPocketBase();
    const methods = await pb.collection('users').listAuthMethods();
    const providers = (methods?.oauth2?.providers || []).map((p) => ({
      name: p.name,
      displayName: p.displayName || p.name,
    }));
    return NextResponse.json({
      passwordEnabled: Boolean(methods?.password?.enabled ?? true),
      oauth2Enabled: Boolean(methods?.oauth2?.enabled && providers.length > 0),
      oauth2Providers: providers,
    });
  } catch {
    return NextResponse.json({
      passwordEnabled: true,
      oauth2Enabled: false,
      oauth2Providers: [],
    });
  }
}
