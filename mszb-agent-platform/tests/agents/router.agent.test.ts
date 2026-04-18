import { describe, it, expect } from 'vitest';
import { RouterAgent } from '@/server/agents/router/router.agent';

describe('RouterAgent', () => {
  const routerAgent = new RouterAgent();

  describe('recognizeIntent', () => {
    it('should return a valid intent result with required fields', async () => {
      const result = await routerAgent.recognizeIntent('测试输入');

      expect(result).toHaveProperty('intent');
      expect(result).toHaveProperty('confidence');
      expect(typeof result.intent).toBe('string');
      expect(typeof result.confidence).toBe('number');
    });

    it('should return confidence score between 0 and 1', async () => {
      const result = await routerAgent.recognizeIntent('任何输入');

      expect(result.confidence).toBeGreaterThanOrEqual(0);
      expect(result.confidence).toBeLessThanOrEqual(1);
    });

    it('should extract entities from input with numbers', async () => {
      const result = await routerAgent.recognizeIntent('统计123和456的数据');

      expect(result.entities).toBeDefined();
      expect(result.entities?.numbers).toBeDefined();
      expect((result.entities?.numbers as number[]).length).toBeGreaterThan(0);
    });

    it('should handle empty input gracefully', async () => {
      const result = await routerAgent.recognizeIntent('');

      expect(result).toHaveProperty('intent');
      expect(result).toHaveProperty('confidence');
    });

    it('should handle long input gracefully', async () => {
      const result = await routerAgent.recognizeIntent('这是一个很长的输入用于测试系统是否能正常处理各种情况包括特殊字符和数字12345');

      expect(result).toHaveProperty('intent');
      expect(result).toHaveProperty('confidence');
    });
  });

  describe('decomposeTask', () => {
    it('should return steps and parallel arrays', () => {
      const result = routerAgent.decomposeTask('测试任务分解');

      expect(result).toHaveProperty('steps');
      expect(result).toHaveProperty('parallel');
      expect(Array.isArray(result.steps)).toBe(true);
      expect(Array.isArray(result.parallel)).toBe(true);
    });

    it('should detect parallel keyword', () => {
      const result = routerAgent.decomposeTask('同时执行多个操作');

      expect(result.parallel[0]).toBe(true);
    });

    it('should split input by sequential keywords', () => {
      const result = routerAgent.decomposeTask('第一步然后第二步接着第三步');

      expect(result.steps.length).toBeGreaterThan(1);
    });

    it('should handle empty input', () => {
      const result = routerAgent.decomposeTask('');

      expect(result.steps.length).toBe(0);
    });
  });
});
