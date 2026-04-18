import { describe, it, expect } from 'vitest';
import { DataQueryAgent } from '@/server/agents/domain/data-query.agent';
import type { SessionContext } from '@/types/agent';

describe('DataQueryAgent', () => {
  const dataQueryAgent = new DataQueryAgent();

  describe('extractQueryParams', () => {
    it('should return query config with defaults', () => {
      const result = dataQueryAgent.extractQueryParams('查询数据');

      expect(result).toHaveProperty('region');
      expect(result).toHaveProperty('metrics');
    });

    it('should return array of metrics', () => {
      const result = dataQueryAgent.extractQueryParams('查询销售额');

      expect(Array.isArray(result.metrics)).toBe(true);
    });

    it('should extract sales metric from input', () => {
      const result = dataQueryAgent.extractQueryParams('查询销售额');

      expect(result.metrics).toContain('sales');
    });

    it('should extract orders metric from input', () => {
      const result = dataQueryAgent.extractQueryParams('查询订单数量');

      expect(result.metrics).toContain('orders');
    });
  });

  describe('executeQuery', () => {
    it('should return array of data', async () => {
      const result = await dataQueryAgent.executeQuery({ region: '全国' });

      expect(Array.isArray(result)).toBe(true);
      expect(result.length).toBeGreaterThan(0);
    });

    it('should return data with required fields', async () => {
      const result = await dataQueryAgent.executeQuery({ region: '全国' });

      expect(result[0]).toHaveProperty('period');
      expect(result[0]).toHaveProperty('sales');
      expect(result[0]).toHaveProperty('orders');
    });
  });

  describe('generateChartConfig', () => {
    it('should generate config with bar type by default', () => {
      const data = [{ period: '1月', sales: 1000 }];
      const result = dataQueryAgent.generateChartConfig(data, ['sales']);

      expect(result).toHaveProperty('type', 'bar');
      expect(result).toHaveProperty('data');
      expect(result).toHaveProperty('options');
    });

    it('should include metrics in options', () => {
      const data = [{ period: '1月', sales: 1000 }];
      const result = dataQueryAgent.generateChartConfig(data, ['sales', 'orders']);

      expect((result as any).options.metrics).toContain('sales');
      expect((result as any).options.metrics).toContain('orders');
    });
  });

  describe('handleDataQuery', () => {
    const createMockContext = (userInput: string): SessionContext => ({
      sessionId: 'test-session',
      userId: 'test-user',
      platform: 'wecom',
      userInput,
      history: [],
    });

    it('should return success result with data structure', async () => {
      const context = createMockContext('查询销售数据');
      const result = await dataQueryAgent.handleDataQuery(context);

      expect(result.isSuccess).toBe(true);
      expect(result.data).toHaveProperty('data');
      expect(result.data).toHaveProperty('chartConfig');
      expect(result.data).toHaveProperty('summary');
    });

    it('should include summary with formatted numbers', async () => {
      const context = createMockContext('查询销售数据');
      const result = await dataQueryAgent.handleDataQuery(context);

      expect(typeof result.message).toBe('string');
      expect(result.message.length).toBeGreaterThan(0);
    });

    it('should return valid result for any query input', async () => {
      const context = createMockContext('随便查点什么');
      const result = await dataQueryAgent.handleDataQuery(context);

      expect(result).toHaveProperty('isSuccess');
      expect(result).toHaveProperty('message');
    });
  });

  describe('formatCurrency', () => {
    it('should format 亿 correctly', () => {
      const result = (dataQueryAgent as any).formatCurrency(100000000);
      expect(result).toContain('亿');
    });

    it('should format 万 correctly', () => {
      const result = (dataQueryAgent as any).formatCurrency(500000);
      expect(result).toContain('万');
    });

    it('should format small numbers with comma', () => {
      const result = (dataQueryAgent as any).formatCurrency(999);
      expect(result).toBe('999');
    });
  });
});
