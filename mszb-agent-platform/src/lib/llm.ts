/**
 * MiniMax LLM 服务
 * 使用 Anthropic API 格式
 */

const MINIMAX_API_URL = process.env.MINIMAX_API_URL || 'https://api.minimax.io/v1/messages';
const MINIMAX_API_KEY = process.env.MINIMAX_API_KEY || '';
const MODEL = process.env.LLM_MODEL || 'MiniMax-M2.7';

export interface LLMMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface LLMResponse {
  content: string;
  usage?: {
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
  };
  model: string;
}

/**
 * 调用 LLM 生成回复 (Anthropic 格式)
 */
export async function chat(
  messages: LLMMessage[],
  options?: {
    temperature?: number;
    maxTokens?: number;
  }
): Promise<LLMResponse> {
  if (!MINIMAX_API_KEY) {
    throw new Error('MINIMAX_API_KEY is not configured');
  }

  // 将 messages 转换为 Anthropic 格式 (content 是对象数组)
  const anthropicMessages = messages
    .filter(m => m.role !== 'system')
    .map(m => ({
      role: m.role as 'user' | 'assistant',
      content: [{ type: 'text' as const, text: m.content }]
    }));

  const systemPrompt = messages.find(m => m.role === 'system')?.content;

  const response = await fetch(MINIMAX_API_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': MINIMAX_API_KEY,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify({
      model: MODEL,
      max_tokens: options?.maxTokens ?? 4096,
      temperature: 1.0, // MiniMax 推荐使用 1.0
      system: systemPrompt,
      messages: anthropicMessages,
    }),
  });

  if (!response.ok) {
    const error = await response.text();
    throw new Error(`LLM API error: ${response.status} - ${error}`);
  }

  const data = await response.json();

  // 解析 Anthropic 响应格式
  let content = '';
  for (const block of data.content || []) {
    if (block.type === 'text') {
      content += block.text;
    }
    // 忽略 thinking 类型
  }

  return {
    content,
    usage: data.usage ? {
      promptTokens: data.usage.input_tokens,
      completionTokens: data.usage.output_tokens,
      totalTokens: data.usage.input_tokens + data.usage.output_tokens,
    } : undefined,
    model: data.model,
  };
}

/**
 * 意图识别 prompt
 */
const INTENT_SYSTEM_PROMPT = `你是一个智能办公助手的意图识别专家。

用户可能发送以下类型的消息：
- 日程相关：日程、会议、开会、安排时间
- 数据查询：查询、销售额、数据、统计、分析
- 文档生成：周报，会议纪要、邮件、公文、生成文档
- 任务管理：任务、分配、提醒、逾期
- 邮件相关：发送邮件、回复邮件

请根据用户输入，识别其意图并提取关键信息。

以 JSON 格式返回：
{
  "intent": "calendar|data_query|document|task|email|unknown",
  "confidence": 0.0-1.0,
  "entities": {
    "时间": "如果涉及时间，提取具体时间",
    "主题": "如果涉及主题，提取主题",
    "其他": "其他关键信息"
  },
  "suggestion": "给用户的建议回复"
}`;

/**
 * 使用 LLM 识别意图
 */
export async function recognizeIntentWithLLM(userInput: string): Promise<{
  intent: string;
  confidence: number;
  entities: Record<string, string>;
  suggestion: string;
}> {
  const response = await chat([
    { role: 'system', content: INTENT_SYSTEM_PROMPT },
    { role: 'user', content: `用户输入：${userInput}` },
  ], { temperature: 0.3 });

  try {
    const jsonMatch = response.content.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      return JSON.parse(jsonMatch[0]);
    }
  } catch (e) {
    // 解析失败
  }

  return {
    intent: 'unknown',
    confidence: 0,
    entities: {},
    suggestion: '抱歉，我无法理解您的意图',
  };
}

/**
 * 文档生成 prompt
 */
export function buildDocumentPrompt(userInput: string, docType: string): LLMMessage[] {
  const prompts: Record<string, string> = {
    weekly_report: `你是一个专业的周报生成助手。根据用户的描述，生成一份专业的周报。

要求：
- 格式规范，使用 Markdown
- 包含：本周工作成果、存在问题、下周计划
- 如果用户没有提供具体内容，可以合理推断但要标注（建议）
- 语言简洁专业

用户输入：${userInput}`,
    meeting_notes: `你是一个专业的会议纪要生成助手。根据用户的描述，生成一份专业的会议纪要。

要求：
- 格式规范，使用 Markdown
- 包含：会议主题、时间、参会人员，会议内容、决议事项、行动项
- 如果用户没有提供具体内容，可以合理推断但要标注（建议）
- 语言简洁专业

用户输入：${userInput}`,
    email: `你是一个专业的商务邮件撰写助手。根据用户的描述，生成一封专业的商务邮件。

要求：
- 格式规范，包含收件人、抄送、主题、正文
- 语言专业得体
- 如果用户没有提供具体内容，可以合理推断但要标注（建议）

用户输入：${userInput}`,
  };

  const systemPrompt = prompts[docType] || `你是一个智能文档生成助手。根据用户输入：${userInput}，生成相应的文档。`;

  return [
    { role: 'system', content: '你是一个专业的办公助手，擅长生成各类办公文档。' },
    { role: 'user', content: systemPrompt },
  ];
}

/**
 * 通用对话 prompt
 */
export function buildGeneralPrompt(userInput: string, history: string[]): LLMMessage[] {
  const historyText = history.length > 0
    ? `\n\n历史对话：\n${history.map(h => `- ${h}`).join('\n')}`
    : '';

  return [
    { role: 'system', content: `你是一个智能办公助手，名字叫"小智"。
你的能力包括：
- 日程与会议管理：安排会议、设置提醒
- 数据查询与分析：查询销售数据、业务报表
- 文档生成：周报，会议纪要、邮件草稿
- 任务管理：创建任务、分配责任人

请用友好、专业的语气回复。如果用户的问题需要调用工具来完成，请明确告知。

当前日期：${new Date().toLocaleDateString('zh-CN')}${historyText}` },
    { role: 'user', content: userInput },
  ];
}
