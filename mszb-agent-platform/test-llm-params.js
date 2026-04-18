const { chat } = require('./src/lib/llm');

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

async function test() {
  const input = '华东和华北的销售总额';
  console.log('Input:', input);

  const response = await chat([
    { role: 'system', content: DATA_QUERY_SYSTEM_PROMPT },
    { role: 'user', content: input },
  ], { temperature: 0.3, maxTokens: 500 });

  console.log('LLM Response:', response.content);

  const jsonMatch = response.content.match(/\{[\s\S]*\}/);
  if (jsonMatch) {
    console.log('Parsed JSON:', jsonMatch[0]);
    const params = JSON.parse(jsonMatch[0]);
    console.log('Params:', params);
  }
}

test().catch(console.error);