import { NextAuthOptions } from 'next-auth';
import CredentialsProvider from 'next-auth/providers/credentials';
import prisma from '@/lib/prisma';
import { AuthenticationException } from '@/server/common/exceptions';

export const authOptions: NextAuthOptions = {
  providers: [
    // 凭证登录 (用于测试/开发)
    CredentialsProvider({
      id: 'credentials',
      name: 'Credentials',
      credentials: {
        userId: { label: 'User ID', type: 'text' },
        platform: { label: 'Platform', type: 'text' },
      },
      async authorize(credentials) {
        if (!credentials?.userId) {
          throw new AuthenticationException('Missing user ID');
        }

        // Demo mode - create mock user when Prisma is not available
        const isDemoMode = credentials.userId === 'demo_user';

        try {
          // 查找或创建用户
          let user = await prisma.user.findUnique({
            where: { external_id: credentials.userId },
          });

          if (!user) {
            user = await prisma.user.create({
              data: {
                external_id: credentials.userId,
                platform: credentials.platform ?? 'web',
                name: `User ${credentials.userId}`,
              },
            });
          }

          return {
            id: user.id,
            name: user.name,
            email: user.email ?? `${credentials.userId}@demo.local`,
            image: user.avatar,
          };
        } catch (error) {
          // Fallback for demo mode when Prisma is not available
          if (isDemoMode) {
            console.warn('Prisma not available, using mock user for demo');
            return {
              id: 'demo_user_id',
              name: 'Demo User',
              email: 'demo@example.com',
              image: null,
            };
          }
          throw new AuthenticationException('Database not available');
        }
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user, account }) {
      // GitHub OAuth 登录时，创建或更新用户
      if (account?.provider === 'github' && user) {
        try {
          const githubUser = await prisma.user.upsert({
            where: { external_id: user.id as string },
            update: {
              name: user.name,
              email: user.email,
              avatar: user.image,
              platform: 'github',
            },
            create: {
              external_id: user.id as string,
              platform: 'github',
              name: user.name ?? 'GitHub User',
              email: user.email ?? '',
              avatar: user.image,
            },
          });
          token.id = githubUser.id;
        } catch (error) {
          console.warn('Prisma not available for GitHub user upsert');
          token.id = user.id as string;
        }
      } else if (user) {
        token.id = user.id;
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        (session.user as any).id = token.id as string;
      }
      return session;
    },
  },
  pages: {
    signIn: '/login',
  },
  session: {
    strategy: 'jwt',
    maxAge: 24 * 60 * 60, // 24 hours
  },
  secret: process.env.NEXTAUTH_SECRET ?? 'dev-secret-key-for-development-only',
};
