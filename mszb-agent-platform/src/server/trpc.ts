import { initTRPC, TRPCError } from '@trpc/server';
import superjson from 'superjson';
import { ZodError } from 'zod';
import prisma from '@/lib/prisma';
import logger from '@/lib/logger';
import {
  AppError,
  BusinessException,
  AuthenticationException,
} from '@/server/common/exceptions';
import type { Session } from 'next-auth';

// Context 类型
export interface Context {
  session: Session | null;
  prisma: typeof prisma;
  logger: typeof logger;
  requestId: string;
}

// 创建 Context (用于 API 路由)
export async function createContext(): Promise<Context> {
  const requestId = crypto.randomUUID();

  return {
    session: null,
    prisma,
    logger,
    requestId,
  };
}

// 初始化 tRPC
const t = initTRPC.context<Context>().create({
  transformer: superjson,
  errorFormatter({ shape, error }) {
    return {
      ...shape,
      data: {
        ...shape.data,
        stack: error.cause instanceof AppError ? undefined : error.stack,
      },
    };
  },
});

// 导出基础程序
export const createTRPCRouter = t.router;
export const publicProcedure = t.procedure;

// 错误处理中间件
const errorMiddleware = t.middleware(({ ctx, next }) => {
  return next().catch((cause) => {
    const log = ctx.logger.child({ requestId: ctx.requestId });

    if (cause instanceof BusinessException) {
      log.warn({ error: cause.message, code: cause.code }, 'Business exception');
      throw new TRPCError({
        code: 'BAD_REQUEST',
        message: cause.message,
        cause,
      });
    }

    if (cause instanceof AuthenticationException) {
      log.warn({ error: cause.message }, 'Authentication exception');
      throw new TRPCError({
        code: 'UNAUTHORIZED',
        message: cause.message,
        cause,
      });
    }

    if (cause instanceof AppError) {
      log.error({ error: cause.message, code: cause.code }, 'App error');
      throw new TRPCError({
        code: 'INTERNAL_SERVER_ERROR',
        message: cause.message,
        cause,
      });
    }

    if (cause instanceof ZodError) {
      log.warn({ errors: cause.errors }, 'Validation error');
      throw new TRPCError({
        code: 'BAD_REQUEST',
        message: 'Validation error',
        cause,
      });
    }

    log.error({ error: cause }, 'Unexpected error');
    throw new TRPCError({
      code: 'INTERNAL_SERVER_ERROR',
      message: 'Internal server error',
    });
  });
});

// 认证中间件
const isAuthed = t.middleware(({ ctx, next }) => {
  const session = ctx.session as Session | null;
  if (!session?.user) {
    throw new TRPCError({
      code: 'UNAUTHORIZED',
      message: 'Not authenticated',
    });
  }
  return next({
    ctx: {
      ...ctx,
      session,
    },
  });
});

// 认证程序 (带有错误处理)
export const protectedProcedure = t.procedure.use(errorMiddleware).use(isAuthed);
