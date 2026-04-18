import { z } from 'zod';
import { randomUUID } from 'crypto';
import { createTRPCRouter, protectedProcedure } from '@/server/trpc';
import { sessionManagementService } from '@/server/services/session-management.service';
import { routerAgent } from '@/server/agents/router/router.agent';
import { maskPii } from '@/server/security/pii';

export const chatRouter = createTRPCRouter({
  /**
   * 发送消息
   */
  send: protectedProcedure
    .input(
      z.object({
        sessionId: z.string(),
        content: z.string().min(1).max(10000),
        options: z
          .object({
            stream: z.boolean().optional().default(false),
            metadata: z.record(z.unknown()).optional(),
          })
          .optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const { sessionId, content, options } = input;
      const user = (ctx.session as any).user;
      const userId = user?.id ?? 'anonymous';
      const requestId = ctx.requestId;

      ctx.logger.info({ requestId, userId, sessionId }, 'Received chat message');

      // 获取或创建会话
      const conversationId = await sessionManagementService.getOrCreateSession(
        userId,
        'wecom',
        sessionId
      );

      // 添加用户消息
      await sessionManagementService.addMessage(
        conversationId,
        'user',
        content,
        options?.metadata
      );

      // 获取会话上下文
      const sessionContext = await sessionManagementService.getSessionContext(conversationId);

      if (!sessionContext) {
        throw new Error('Failed to get session context');
      }

      // 识别意图
      const intent = await routerAgent.recognizeIntent(content);

      // 路由到对应的 Agent
      const routeResult = await routerAgent.route(
        {
          sessionId: conversationId,
          userId,
          platform: 'wecom',
          userInput: content,
          history: sessionContext.context.history,
        },
        intent
      );

      // 添加助手消息
      await sessionManagementService.addMessage(
        conversationId,
        'assistant',
        routeResult.message ?? '处理中...',
        {
          taskId: routeResult.taskId,
          intent: intent.intent,
          agentType: intent.intent,
        }
      );

      return {
        code: 0,
        message: 'success',
        data: {
          taskId: routeResult.taskId,
          conversationId,
          intent: intent.intent,
          agentType: intent.intent,
          message: routeResult.message,
        },
        requestId,
        timestamp: Date.now(),
      };
    }),

  /**
   * 获取会话历史
   */
  getHistory: protectedProcedure
    .input(
      z.object({
        sessionId: z.string(),
        limit: z.number().min(1).max(100).optional().default(50),
        before: z.string().optional(),
      })
    )
    .query(async ({ ctx, input }) => {
      const { sessionId, limit, before } = input;
      const user = (ctx.session as any).user;

      const conversation = await ctx.prisma.conversation.findUnique({
        where: { session_id: sessionId },
      });

      if (!conversation || conversation.user_id !== user?.id) {
        throw new Error('Conversation not found');
      }

      const messages = await ctx.prisma.message.findMany({
        where: {
          conversation_id: conversation.id,
          ...(before ? { id: { lt: before } } : {}),
        },
        orderBy: { created_at: 'desc' },
        take: limit,
      });

      return {
        code: 0,
        message: 'success',
        data: {
          messages: messages.reverse().map((m) => ({
            id: m.id,
            role: m.role,
            content: m.content,
            metadata: m.metadata,
            createdAt: m.created_at,
          })),
          hasMore: messages.length === limit,
        },
        timestamp: Date.now(),
      };
    }),

  /**
   * 获取用户会话列表
   */
  listConversations: protectedProcedure
    .input(
      z.object({
        limit: z.number().min(1).max(50).optional().default(20),
      })
    )
    .query(async ({ ctx, input }) => {
      const user = (ctx.session as any).user;

      const conversations = await sessionManagementService.getUserConversations(
        user?.id ?? 'anonymous',
        input.limit
      );

      return {
        code: 0,
        message: 'success',
        data: { conversations },
        timestamp: Date.now(),
      };
    }),

  /**
   * 关闭会话
   */
  closeSession: protectedProcedure
    .input(
      z.object({
        sessionId: z.string(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const { sessionId } = input;
      const user = (ctx.session as any).user;

      const conversation = await ctx.prisma.conversation.findUnique({
        where: { session_id: sessionId },
      });

      if (!conversation || conversation.user_id !== user?.id) {
        throw new Error('Conversation not found');
      }

      await sessionManagementService.closeSession(conversation.id);

      return {
        code: 0,
        message: 'success',
        timestamp: Date.now(),
      };
    }),
});
