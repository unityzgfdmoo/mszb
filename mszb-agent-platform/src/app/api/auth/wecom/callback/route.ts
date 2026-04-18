/**
 * 企业微信 OAuth 回调处理
 *
 * GET /api/auth/wecom/callback?code=xxx
 *
 * 在企业微信授权后，会回调此接口
 * 我们用 code 换取用户的 access_token，然后获取用户信息
 */

import { NextRequest, NextResponse } from 'next/server';
import { handleWeChatWorkOAuth } from '@/server/integration/wecom/mock';
import { signIn } from 'next-auth/react';

export async function GET(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams;
  const code = searchParams.get('code');
  const state = searchParams.get('state');

  if (!code) {
    return NextResponse.json({ error: 'Missing code' }, { status: 400 });
  }

  try {
    // 通过 code 获取用户信息
    const user = await handleWeChatWorkOAuth(code);

    // 使用企业微信的 userId 进行登录
    // NextAuth 会自动创建/更新用户记录
    const result = await signIn('credentials', {
      userId: user.userId,
      platform: 'wecom',
      redirect: false,
    });

    if (result?.ok) {
      // 重定向到首页或 state 中指定的页面
      const redirectUrl = state ?? '/';
      return NextResponse.redirect(new URL(redirectUrl, request.url));
    }

    return NextResponse.json({ error: 'Sign in failed' }, { status: 401 });
  } catch (error) {
    console.error('[WeChatWork OAuth Error]', error);
    return NextResponse.json(
      { error: 'OAuth callback failed' },
      { status: 500 }
    );
  }
}
