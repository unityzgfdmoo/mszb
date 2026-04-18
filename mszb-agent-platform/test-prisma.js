const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function test() {
  // 模拟 LLM 提取的参数
  const config = {
    region: '华东',
    dateRange: undefined,
    metrics: ['sales_amount', 'order_count'],
    groupBy: ['region']
  };

  console.log('Config:', config);

  // 构建查询条件
  const where = {};
  if (config.region && config.region !== '全国') {
    where.region = config.region;
  }

  console.log('Where:', where);

  const data = await prisma.sales_data.groupBy({
    by: ['region'],
    where,
    _sum: {
      sales_amount: true,
      order_count: true,
      avg_price: true,
    },
    orderBy: {
      _sum: { sales_amount: 'desc' },
    },
    take: 10,
  });

  console.log('Result:', JSON.stringify(data, null, 2));

  // 格式化结果
  const formattedData = data.map(item => ({
    region: item.region,
    sales_amount: Number(item._sum.sales_amount || 0),
    order_count: item._sum.order_count || 0,
    avg_price: Number(item._sum.avg_price || 0),
  }));

  console.log('Formatted:', formattedData);

  await prisma.$disconnect();
}

test().catch(console.error);