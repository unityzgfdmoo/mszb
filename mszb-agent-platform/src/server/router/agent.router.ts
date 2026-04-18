import { z } from 'zod';
import { randomUUID } from 'crypto';
import { createTRPCRouter, protectedProcedure } from '@/server/trpc';
import { hitlService } from '@/server/security/hitl';
import { sandboxManager } from '@/server/sandbox';
import type { RiskLevel } from '@/types/api';

export const agentRouter = createTRPCRouter({
  /**
   * 执行 Agent 任务
   */
  execute: protectedProcedure
    .input(
      z.object({
        conversationId: z.string(),
        agentType: z.enum(['calendar', 'data_query', 'document', 'task', 'email']),
        userInput: z.string(),
        parameters: z.record(z.unknown()).optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const { conversationId, agentType, userInput, parameters = {} } = input;
      const user = (ctx.session as any)?.user;
      const userId = user?.id ?? 'anonymous';
      const taskId = randomUUID();

      ctx.logger.info({
        taskId,
        conversationId,
        agentType,
        userId,
      }, 'Starting agent execution');

      // 创建执行日志
      const executionLog = await ctx.prisma.agent_execution_log.create({
        data: {
          id: randomUUID(),
          task_id: taskId,
          user_id: userId,
          agent_type: agentType,
          user_prompt: userInput,
          status: 'running',
        },
      });

      try {
        // 判断风险等级 (简化实现)
        const riskLevel: RiskLevel = agentType === 'email' ? 'L3' : 'L1';

        // 检查是否需要 HITL 审批
        if (hitlService.needsApproval(riskLevel)) {
          ctx.logger.info({ taskId, riskLevel }, 'HITL approval required');

          await hitlService.createApprovalRequest({
            executionLogId: executionLog.id,
            taskContext: {
              taskId,
              userId,
              sessionId: conversationId,
              userInput,
              intent: {
                intent: agentType,
                confidence: 1.0,
                suggestedAgent: agentType as any,
              },
              agentType: agentType as any,
              status: 'running',
              toolCalls: [],
              riskLevel,
              createdAt: new Date(),
            },
            riskLevel,
            reason: `Agent ${agentType} operation requires approval`,
          });

          return {
            code: 0,
            message: 'pending_approval',
            data: {
              taskId,
              executionLogId: executionLog.id,
              hitlStatus: 'pending',
              riskLevel,
            },
            timestamp: Date.now(),
          };
        }

        // 直接执行
        const result = await executeAgentTask(agentType, userInput, parameters);

        // 更新执行日志
        await ctx.prisma.agent_execution_log.update({
          where: { id: executionLog.id },
          data: {
            status: 'completed',
            completed_at: new Date(),
            tool_calls: result.toolCalls as any,
            tool_results: result.results as any,
          },
        });

        return {
          code: 0,
          message: 'success',
          data: {
            taskId,
            executionLogId: executionLog.id,
            status: 'completed',
            result: result.data,
          },
          timestamp: Date.now(),
        };
      } catch (error) {
        const errorMsg = error instanceof Error ? error.message : 'Unknown error';

        ctx.logger.error({ taskId, error: errorMsg }, 'Agent execution failed');

        await ctx.prisma.agent_execution_log.update({
          where: { id: executionLog.id },
          data: {
            status: 'failed',
            error_msg: errorMsg,
            completed_at: new Date(),
          },
        });

        throw error;
      }
    }),

  /**
   * 执行代码 (Sandbox)
   */
  executeCode: protectedProcedure
    .input(
      z.object({
        code: z.string(),
        language: z.enum(['python', 'javascript', 'typescript']),
        timeout: z.number().optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const { code, language, timeout } = input;

      ctx.logger.info({ codeLength: code.length, language }, 'Executing code in sandbox');

      const result = await sandboxManager.execute({
        code,
        language,
        timeout,
      });

      return {
        code: 0,
        message: 'success',
        data: result,
        timestamp: Date.now(),
      };
    }),

  /**
   * 获取执行日志
   */
  getExecutionLog: protectedProcedure
    .input(
      z.object({
        taskId: z.string(),
      })
    )
    .query(async ({ ctx, input }) => {
      const { taskId } = input;
      const user = (ctx.session as any)?.user;

      const log = await ctx.prisma.agent_execution_log.findFirst({
        where: {
          task_id: taskId,
          user_id: user?.id,
        },
      });

      if (!log) {
        throw new Error('Execution log not found');
      }

      return {
        code: 0,
        message: 'success',
        data: {
          id: log.id,
          taskId: log.task_id,
          agentType: log.agent_type,
          userPrompt: log.user_prompt,
          agentThought: log.agent_thought,
          toolCalls: log.tool_calls,
          toolResults: log.tool_results,
          riskLevel: log.risk_level,
          hitlStatus: log.hitl_status,
          status: log.status,
          errorMsg: log.error_msg,
          createdAt: log.created_at,
          completedAt: log.completed_at,
        },
        timestamp: Date.now(),
      };
    }),
});

/**
 * 辅助方法: 执行 Agent 任务
 */
async function executeAgentTask(
  agentType: string,
  userInput: string,
  _parameters: Record<string, unknown>
): Promise<{ toolCalls: unknown[]; results: unknown; data: unknown }> {
  const toolCalls: unknown[] = [];
  let results: unknown;
  let data: unknown;

  switch (agentType) {
    case 'calendar':
      data = { message: '日程功能开发中', eventId: randomUUID() };
      break;
    case 'data_query':
      data = { message: '数据查询功能开发中', data: [] };
      break;
    case 'document':
      data = { message: '文档生成功能开发中', documentId: randomUUID() };
      break;
    case 'task':
      data = { message: '任务管理功能开发中', taskId: randomUUID() };
      break;
    case 'email':
      data = { message: '邮件功能开发中', emailId: randomUUID() };
      break;
    default:
      data = { message: 'Unknown agent type' };
  }

  return { toolCalls, results, data };
}
