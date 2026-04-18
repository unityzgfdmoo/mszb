const { PrismaClient } = require('@prisma/client');
const { chat } = require('./src/lib/llm');

const prisma = new PrismaClient();

const DATA_QUERY_SYSTEM_PROMPT = `你是一个数据分析助手，擅长理解用户的自然语言查询并提取查询参数。

根据用户的查询，返回 JSON 格式的参数：
{
  "region": "华东|华北|华南|华中|东北|西南|西北|全国",
  "product": "产品类别（如：电子产品、服装、食品等）",
  "dateRange": {
    "start": "YYYY-MM-DD",
    "end": "YYYY-MM-DD"
  },
  "metrics": ["sales_amount", "order_count", "avg_price"],
  "groupBy": ["region", "product", "month"]
}

注意：
- 只返回 JSON，不要有其他文字
- 如果用户没有指定区域，默认"全国"
- 如果用户没有指定时间，默认最近30天
- dateRange 的格式必须是 YYYY-MM-DD`;

async function extractQueryParams(userInput) {
  const response = await chat([
    { role: 'system', content: DATA_QUERY_SYSTEM_PROMPT },
    { role: 'user', content: userInput },
  ], { temperature: 0.3, maxTokens: 500 });

  console.log('LLM Response:', response.content);

  const jsonMatch = response.content.match(/\{[\s\S]*\}/);
  if (jsonMatch) {
    const params = JSON.parse(jsonMatch[0]);
    return {
      region: params.region || '全国',
      product: params.product,
      dateRange: params.dateRange ? {
        start: new Date(params.dateRange.start),
        end: new Date(params.dateRange.end),
      } : undefined,
      metrics: params.metrics || ['sales_amount', 'order_count'],
      groupBy: params.groupBy || ['region'],
    };
  }
  return { region: '全国', metrics: ['sales_amount', 'order_count'], groupBy: ['region'] };
}

async function executeQuery(config) {
  const { region, product, dateRange, metrics = ['sales_amount'], groupBy = ['region'] } = config;

  console.log('executeQuery config:', config);

  // 构建查询条件
  const where = {};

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

  console.log('where:', where);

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

  return {
    summary: '',
    data: formattedData,
    chartConfig: {
      type: 'bar',
      title: `${region}地区销售数据`,
      data: formattedData,
      metrics,
    },
  };
}

async function test() {
  const userInput = '华东和华北的销售总额';
  console.log('=== Testing:', userInput, '===');

  const config = await extractQueryParams(userInput);
  console.log('Extracted config:', config);

  const result = await executeQuery(config);
  console.log('Execute result:', JSON.stringify(result, null, 2));

  await prisma.$disconnect();
}

test().catch(console.error);