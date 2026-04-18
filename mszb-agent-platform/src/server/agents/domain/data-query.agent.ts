import type { AgentResult, SessionContext } from '@/types/agent';
import { chat } from '@/lib/llm';
import prisma from '@/lib/prisma';
import logger from '@/lib/logger';

/**
 * 数据查询配置
 */
interface QueryConfig {
  region?: string;
  province?: string;
  city?: string;
  product?: string;
  category?: string;
  dateRange?: { start: Date; end: Date };
  metrics?: string[];
  groupBy?: string[];
}

/**
 * 查询结果
 */
interface QueryResult {
  summary: string;
  data: Record<string, unknown>[];
  chartConfig: {
    type: 'bar' | 'line' | 'pie';
    title: string;
    data: Record<string, unknown>[];
    metrics: string[];
  };
}

/**
 * LLM 提示词：数据查询
 */
const DATA_QUERY_SYSTEM_PROMPT = `你是一个数据分析助手，擅长理解用户的自然语言查询并提取查询参数。

根据用户的查询，返回 JSON 格式的参数：
{
  "region": "华东|华北|华南|华中|东北|西南|西北|全国",
  "product": "产品类别（如：电子产品、服装、食品等），如果用户没有指定具体产品则不填或填null",
  "metrics": ["sales_amount", "order_count", "avg_price"],
  "groupBy": ["region", "product", "month"]
}

**重要规则**：
1. 只返回 JSON，不要有任何其他文字
2. region 字段只能填入以下值之一：华东、华北、华南、华中、东北、西北、全国。如果都没提到就填"全国"
3. product 字段只能填实际的产品类别名称，如：电子产品、服装、食品、零食、饮料等。**绝对不要**把"销售额"、"销售数据"、"订单数"、"销售量"、"全部"等当作产品名！
4. metrics 字段表示用户想查询的指标，如：sales_amount(销售额)、order_count(订单数)、avg_price(平均单价)
5. 如果用户没有提到时间，不要设置 dateRange，让系统使用默认的90天范围
6. **禁止**返回日期范围（dateRange 字段），除非用户明确指定了具体的日期或时间段`;

export class DataQueryAgent {
  private log = logger.child({ module: 'DataQueryAgent' });

  /**
   * 从用户输入提取查询参数 (使用 LLM)
   */
  async extractQueryParams(userInput: string): Promise<QueryConfig> {
    try {
      const response = await chat([
        { role: 'system', content: DATA_QUERY_SYSTEM_PROMPT },
        { role: 'user', content: userInput },
      ], { temperature: 0.3, maxTokens: 500 });

      const jsonMatch = response.content.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        const params = JSON.parse(jsonMatch[0]);

        // 验证 region 必须是有效值
        const validRegions = ['华东', '华北', '华南', '华中', '东北', '西南', '西北', '全国'];
        const region = validRegions.includes(params.region) ? params.region : '全国';

        // 解析 dateRange（如果 LLM 返回了的话）
        let dateRange;
        if (params.dateRange && params.dateRange.start && params.dateRange.end) {
          const start = new Date(params.dateRange.start);
          const end = new Date(params.dateRange.end);
          const ninetyDaysAgo = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000);

          // 只接受90天内的日期范围，过期的一律忽略
          if (start >= ninetyDaysAgo && start <= end) {
            dateRange = { start, end };
          } else {
            this.log.warn({ dateRange: params.dateRange }, 'LLM returned invalid/expired dateRange, ignoring');
          }
        }

        return {
          region,
          product: params.product || undefined,
          dateRange,
          metrics: params.metrics?.length ? params.metrics : ['sales_amount', 'order_count'],
          groupBy: params.groupBy?.length ? params.groupBy : ['region'],
        };
      }
    } catch (error) {
      this.log.warn({ error }, 'Failed to parse query params with LLM');
    }

    // 回退到基础解析
    return this.extractQueryParamsBasic(userInput);
  }

  /**
   * 基础参数提取 (关键词匹配)
   */
  private extractQueryParamsBasic(userInput: string): QueryConfig {
    const config: QueryConfig = {
      region: '全国',
      metrics: ['sales_amount', 'order_count'],
      dateRange: {
        start: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000),
        end: new Date(),
      },
    };

    // 提取区域
    const regions = ['华东', '华北', '华南', '华中', '东北', '西南', '西北'];
    for (const region of regions) {
      if (userInput.includes(region)) {
        config.region = region;
        break;
      }
    }

    // 提取时间
    const quarterMatch = userInput.match(/第(\d)季度/);
    if (quarterMatch) {
      const quarter = parseInt(quarterMatch[1]);
      const year = new Date().getFullYear();
      config.dateRange = {
        start: new Date(year, (quarter - 1) * 3, 1),
        end: new Date(year, quarter * 3, 0),
      };
    }

    return config;
  }

  /**
   * 执行数据查询
   */
  async executeQuery(config: QueryConfig): Promise<QueryResult> {
    const { region, product, dateRange, metrics = ['sales_amount'], groupBy = ['region'] } = config;

    this.log.info({ config }, 'Executing data query');

    // 构建查询条件
    const where: Record<string, unknown> = {};

    if (region && region !== '全国') {
      where.region = region;
    }

    if (product) {
      where.product = { contains: product };
    }

    if (dateRange) {
      where.record_date = {
        gte: dateRange.start,
        lte: dateRange.end,
      };
    }

    // 执行查询 - 按区域分组
    const data = await prisma.sales_data.groupBy({
      by: ['region'],
      where,
      _sum: {
        sales_amount: true,
        order_count: true,
        avg_price: true,
      },
      orderBy: {
        _sum: {
          sales_amount: 'desc',
        },
      },
      take: 10,
    });

    // 格式化结果
    const formattedData = data.map(item => ({
      region: item.region,
      sales_amount: Number(item._sum.sales_amount || 0),
      order_count: item._sum.order_count || 0,
      avg_price: Number(item._sum.avg_price || 0),
    }));

    // 计算总计
    const totalSales = formattedData.reduce((sum, item) => sum + item.sales_amount, 0);
    const totalOrders = formattedData.reduce((sum, item) => sum + item.order_count, 0);

    // 生成总结
    const summary = region === '全国'
      ? `全国销售总额 ¥${this.formatCurrency(totalSales)}，总订单 ${totalOrders} 笔`
      : `${region}地区销售总额 ¥${this.formatCurrency(totalSales)}，总订单 ${totalOrders} 笔`;

    return {
      summary,
      data: formattedData,
      chartConfig: {
        type: 'bar',
        title: `${region}地区销售数据`,
        data: formattedData,
        metrics,
      },
    };
  }

  /**
   * 处理数据查询请求
   */
  async handleDataQuery(context: SessionContext): Promise<AgentResult> {
    const { userInput } = context;

    try {
      // 1. 提取查询参数
      this.log.info({ userInput }, 'Extracting query params');
      const config = await this.extractQueryParams(userInput);

      // 2. 检查是否有数据
      const dataCount = await prisma.sales_data.count();
      if (dataCount === 0) {
        // 没有数据，返回示例查询结果
        return {
          isSuccess: true,
          message: '数据库暂无销售数据，请先导入数据。\n\n示例查询结果（模拟）：',
          data: this.getSampleData(config),
        };
      }

      // 3. 执行查询
      const result = await this.executeQuery(config);

      // 4. 生成自然语言总结 (使用 LLM)
      const summaryText = await this.generateSummary(userInput, result);

      return {
        isSuccess: true,
        message: summaryText,
        data: result,
      };
    } catch (error) {
      this.log.error({ error }, 'Data query failed');
      return {
        isSuccess: false,
        errorCode: 'DATA_QUERY_FAILED',
        message: `数据查询失败: ${error instanceof Error ? error.message : '未知错误'}`,
      };
    }
  }

  /**
   * 生成自然语言总结
   */
  private async generateSummary(userInput: string, result: QueryResult): Promise<string> {
    try {
      const prompt = `根据以下查询结果，用简洁专业的语言总结：

用户查询：${userInput}

查询结果：
- 总销售额：¥${this.formatCurrency(result.data.reduce((sum, d) => sum + Number(d.sales_amount), 0))}
- 总订单数：${result.data.reduce((sum, d) => sum + Number(d.order_count), 0)} 笔
- 各区域数据：${result.data.map(d => `${d.region}¥${this.formatCurrency(Number(d.sales_amount))}`).join('、')}

请生成 2-3 句话的总结，包含数据洞察。`;

      const response = await chat([
        { role: 'system', content: '你是一个专业的数据分析师，擅长总结销售数据。' },
        { role: 'user', content: prompt },
      ], { temperature: 0.7, maxTokens: 500 });

      return response.content;
    } catch (error) {
      return result.summary;
    }
  }

  /**
   * 示例数据 (当数据库为空时)
   */
  private getSampleData(config: QueryConfig) {
    const region = config.region || '全国';
    const sampleData = [
      { region: '华东', sales_amount: 2850000, order_count: 12500 },
      { region: '华北', sales_amount: 2320000, order_count: 10200 },
      { region: '华南', sales_amount: 1980000, order_count: 8900 },
      { region: '华中', sales_amount: 1560000, order_count: 7200 },
      { region: '西南', sales_amount: 1240000, order_count: 5800 },
    ];

    const filteredData = region === '全国'
      ? sampleData
      : sampleData.filter(d => d.region === region);

    const totalSales = filteredData.reduce((sum, d) => sum + d.sales_amount, 0);
    const totalOrders = filteredData.reduce((sum, d) => sum + d.order_count, 0);

    return {
      summary: `${region}地区销售总额 ¥${this.formatCurrency(totalSales)}，总订单 ${totalOrders} 笔`,
      data: filteredData,
      chartConfig: {
        type: 'bar',
        title: `${region}地区销售数据（示例）`,
        data: filteredData,
        metrics: ['sales_amount', 'order_count'],
      },
    };
  }

  /**
   * 格式化货币
   */
  private formatCurrency(value: number): string {
    if (value >= 100000000) {
      return `${(value / 100000000).toFixed(2)}亿`;
    } else if (value >= 10000) {
      return `${(value / 10000).toFixed(2)}万`;
    }
    return value.toLocaleString();
  }
}

export const dataQueryAgent = new DataQueryAgent();
