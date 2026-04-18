import { createTRPCRouter } from '@/server/trpc';
import { chatRouter } from './chat.router';
import { agentRouter } from './agent.router';
import { toolRouter } from './tool.router';
import { hitlRouter } from './hitl.router';

export const appRouter = createTRPCRouter({
  chat: chatRouter,
  agent: agentRouter,
  tool: toolRouter,
  hitl: hitlRouter,
});

// 导出类型
export type AppRouter = typeof appRouter;
