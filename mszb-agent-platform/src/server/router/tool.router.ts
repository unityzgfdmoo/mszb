import { z } from 'zod';
import { randomUUID } from 'crypto';
import { createTRPCRouter, protectedProcedure } from '@/server/trpc';
import { prisma } from '@/lib/prisma';
import { ToolExecutionException, ResourceNotFoundException } from '@/server/common/exceptions';
import type { RiskLevel } from '@/types/api';

export const toolRouter = createTRPCRouter({
  /**
   * 注册新工具
   */
  register: protectedProcedure
    .input(
      z.object({
        name: z.string().min(1).max(100),
        description: z.string().optional(),
        endpoint: z.string().url(),
        method: z.enum(['GET', 'POST', 'PUT', 'DELETE']),
        riskLevel: z.enum(['L1', 'L2', 'L3', 'L4']).default('L1'),
        authType: z.enum(['token_pass', 'user_delegate']).default('token_pass'),
        parameters: z
          .array(
            z.object({
              name: z.string(),
              type: z.enum(['string', 'number', 'boolean', 'object', 'array']),
              required: z.boolean().optional(),
              description: z.string().optional(),
              default: z.unknown().optional(),
              enum: z.array(z.string()).optional(),
            })
          )
          .optional(),
        headers: z.record(z.string()).optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const tool = await ctx.prisma.tool.create({
        data: {
          id: randomUUID(),
          name: input.name,
          description: input.description,
          endpoint: input.endpoint,
          method: input.method,
          risk_level: input.riskLevel,
          auth_type: input.authType,
          parameters: input.parameters as any,
          headers: input.headers as any,
          enabled: true,
        },
      });

      ctx.logger.info({ toolId: tool.id, name: tool.name }, 'Tool registered');

      return {
        code: 0,
        message: 'success',
        data: { toolId: tool.id },
        timestamp: Date.now(),
      };
    }),

  /**
   * 获取工具列表
   */
  list: protectedProcedure
    .input(
      z.object({
        enabled: z.boolean().optional(),
        riskLevel: z.enum(['L1', 'L2', 'L3', 'L4']).optional(),
        limit: z.number().min(1).max(100).optional().default(50),
      })
    )
    .query(async ({ ctx, input }) => {
      const tools = await ctx.prisma.tool.findMany({
        where: {
          ...(input.enabled !== undefined ? { enabled: input.enabled } : {}),
          ...(input.riskLevel ? { risk_level: input.riskLevel } : {}),
        },
        orderBy: { created_at: 'desc' },
        take: input.limit,
      });

      return {
        code: 0,
        message: 'success',
        data: {
          tools: tools.map((t) => ({
            id: t.id,
            name: t.name,
            description: t.description,
            endpoint: t.endpoint,
            method: t.method,
            riskLevel: t.risk_level,
            authType: t.auth_type,
            enabled: t.enabled,
            createdAt: t.created_at,
          })),
        },
        timestamp: Date.now(),
      };
    }),

  /**
   * 获取工具详情
   */
  get: protectedProcedure
    .input(z.object({ id: z.string() }))
    .query(async ({ ctx, input }) => {
      const tool = await ctx.prisma.tool.findUnique({
        where: { id: input.id },
      });

      if (!tool) {
        throw new ResourceNotFoundException('Tool', input.id);
      }

      return {
        code: 0,
        message: 'success',
        data: {
          id: tool.id,
          name: tool.name,
          description: tool.description,
          endpoint: tool.endpoint,
          method: tool.method,
          riskLevel: tool.risk_level,
          authType: tool.auth_type,
          parameters: tool.parameters,
          headers: tool.headers,
          enabled: tool.enabled,
          createdAt: tool.created_at,
          updatedAt: tool.updated_at,
        },
        timestamp: Date.now(),
      };
    }),

  /**
   * 更新工具
   */
  update: protectedProcedure
    .input(
      z.object({
        id: z.string(),
        name: z.string().min(1).max(100).optional(),
        description: z.string().optional(),
        endpoint: z.string().url().optional(),
        method: z.enum(['GET', 'POST', 'PUT', 'DELETE']).optional(),
        riskLevel: z.enum(['L1', 'L2', 'L3', 'L4']).optional(),
        authType: z.enum(['token_pass', 'user_delegate']).optional(),
        parameters: z.array(z.any()).optional(),
        headers: z.record(z.string()).optional(),
        enabled: z.boolean().optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const { id, ...updates } = input;

      const tool = await ctx.prisma.tool.update({
        where: { id },
        data: {
          ...(updates.name && { name: updates.name }),
          ...(updates.description !== undefined && { description: updates.description }),
          ...(updates.endpoint && { endpoint: updates.endpoint }),
          ...(updates.method && { method: updates.method }),
          ...(updates.riskLevel && { risk_level: updates.riskLevel }),
          ...(updates.authType && { auth_type: updates.authType }),
          ...(updates.parameters && { parameters: updates.parameters as any }),
          ...(updates.headers && { headers: updates.headers as any }),
          ...(updates.enabled !== undefined && { enabled: updates.enabled }),
        },
      });

      ctx.logger.info({ toolId: tool.id }, 'Tool updated');

      return {
        code: 0,
        message: 'success',
        data: { toolId: tool.id },
        timestamp: Date.now(),
      };
    }),

  /**
   * 删除工具
   */
  delete: protectedProcedure
    .input(z.object({ id: z.string() }))
    .mutation(async ({ ctx, input }) => {
      await ctx.prisma.tool.delete({
        where: { id: input.id },
      });

      ctx.logger.info({ toolId: input.id }, 'Tool deleted');

      return {
        code: 0,
        message: 'success',
        timestamp: Date.now(),
      };
    }),

  /**
   * 执行工具
   */
  execute: protectedProcedure
    .input(
      z.object({
        toolId: z.string(),
        parameters: z.record(z.unknown()).optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const { toolId, parameters = {} } = input;

      const tool = await ctx.prisma.tool.findUnique({
        where: { id: toolId },
      });

      if (!tool || !tool.enabled) {
        throw new ResourceNotFoundException('Tool', toolId);
      }

      // 检查风险等级
      const riskLevel = tool.risk_level as RiskLevel;
      if (riskLevel === 'L3' || riskLevel === 'L4') {
        // 需要 HITL 审批，这里简化处理
        throw new ToolExecutionException(
          `Tool ${tool.name} requires HITL approval`,
          tool.name
        );
      }

      // TODO: 实际调用工具端点
      // 这里简化实现，实际应该使用 fetch 或 HTTP 客户端调用工具 API

      ctx.logger.info({ toolId, toolName: tool.name }, 'Tool executed');

      return {
        code: 0,
        message: 'success',
        data: {
          toolName: tool.name,
          result: { message: 'Tool execution placeholder' },
        },
        timestamp: Date.now(),
      };
    }),
});
