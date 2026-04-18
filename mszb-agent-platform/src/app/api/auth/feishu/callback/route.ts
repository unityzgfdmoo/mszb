/**
 * 飞书 OAuth 回调处理
 *
 * GET /api/auth/feishu/callback?code=xxx
 */

import { NextRequest, NextResponse } from 'next/server';
import { handleFeishuOAuth } from '@/server/integration/feishu/mock';
import { signIn } from 'next-auth/react';

export async function GET(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams;
  const code = searchParams.get('code');
  const state = searchParams.get('state');

  if (!code) {
    return NextResponse.json({ error: 'Missing code' }, { status: 400 });
  }

  try {
    const user = await handleFeishuOAuth(code);

    const result = await signIn('credentials', {
      userId: user.openId,
      platform: 'feishu',
      redirect: false,
    });

    if (result?.ok) {
      const redirectUrl = state ?? '/';
      return NextResponse.redirect(new URL(redirectUrl, request.url));
    }

    return NextResponse.json({ error: 'Sign in failed' }, { status: 401 });
  } catch (error) {
    console.error('[Feishu OAuth Error]', error);
    return NextResponse.json(
      { error: 'OAuth callback failed' },
      { status: 500 }
    );
  }
}
