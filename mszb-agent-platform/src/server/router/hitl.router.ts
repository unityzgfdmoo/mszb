import { z } from 'zod';
import { createTRPCRouter, protectedProcedure } from '@/server/trpc';
import { hitlService } from '@/server/security/hitl';

export const hitlRouter = createTRPCRouter({
  /**
   * 获取待审批列表
   */
  listPending: protectedProcedure
    .input(
      z.object({
        limit: z.number().min(1).max(50).optional().default(20),
      })
    )
    .query(async ({ ctx, input }) => {
      const pendingApprovals = await ctx.prisma.hitl_approval.findMany({
        where: {
          action: 'pending',
          expires_at: { gt: new Date() },
        },
        orderBy: { created_at: 'desc' },
        take: input.limit,
      });

      return {
        code: 0,
        message: 'success',
        data: {
          approvals: pendingApprovals.map((a) => ({
            id: a.id,
            executionLogId: a.execution_log_id,
            riskLevel: a.risk_level,
            createdAt: a.created_at,
            expiresAt: a.expires_at,
          })),
        },
        timestamp: Date.now(),
      };
    }),

  /**
   * 审批操作
   */
  approve: protectedProcedure
    .input(
      z.object({
        approvalId: z.string(),
        approved: z.boolean(),
        comment: z.string().optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const user = (ctx.session as any)?.user;
      const { approvalId, approved, comment } = input;

      await hitlService.processApproval(approvalId, {
        approved,
        comment,
        operatorId: user?.id,
      });

      return {
        code: 0,
        message: 'success',
        data: { approved },
        timestamp: Date.now(),
      };
    }),

  /**
   * 检查审批状态
   */
  checkStatus: protectedProcedure
    .input(
      z.object({
        executionLogId: z.string(),
      })
    )
    .query(async ({ ctx, input }) => {
      const { executionLogId } = input;

      const status = await hitlService.checkApproval(executionLogId);

      return {
        code: 0,
        message: 'success',
        data: { status },
        timestamp: Date.now(),
      };
    }),
});
