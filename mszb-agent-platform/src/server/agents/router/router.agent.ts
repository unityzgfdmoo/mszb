import { randomUUID } from 'crypto';
import type { AgentResult, IntentResult, SessionContext, AgentType } from '@/types/agent';
import { AgentExecutionException } from '@/server/common/exceptions';
import logger from '@/lib/logger';
import { agentOrchestrator } from '@/server/agents/orchestrator/agent-orchestrator';
import { recognizeIntentWithLLM } from '@/lib/llm';

// 意图关键词映射
const INTENT_KEYWORDS: Record<string, string[]> = {
  calendar: ['日程', '会议', '安排', 'schedule', 'meeting', 'calendar'],
  data_query: ['查询', '销售', '数据', '统计', '分析', 'query', 'sales', 'data', 'report'],
  document: ['文档', '生成', '周报', '会议纪要', '撰写', 'document', 'report', 'summary'],
  task: ['任务', '分配', '提醒', '逾期', 'task', 'assign', 'remind'],
  email: ['邮件', '发送', '回复', 'email', 'send', 'reply'],
};

// 意图置信度阈值
const CONFIDENCE_THRESHOLD = 0.6;

export class RouterAgent {
  private logger = logger.child({ module: 'RouterAgent' });

  /**
   * 识别用户意图 (使用 LLM)
   */
  async recognizeIntent(userInput: string): Promise<IntentResult> {
    try {
      // 使用 LLM 进行意图识别
      const llmResult = await recognizeIntentWithLLM(userInput);

      const intent = llmResult.intent as AgentType;
      const confidence = llmResult.confidence;
      const suggestedAgent = confidence >= CONFIDENCE_THRESHOLD ? intent : undefined;

      this.logger.info({
        userInput,
        recognizedIntent: intent,
        confidence,
        entities: llmResult.entities,
        suggestion: llmResult.suggestion,
      }, 'Intent recognition via LLM');

      return {
        intent: intent || 'unknown',
        confidence: confidence || 0,
        entities: llmResult.entities,
        suggestedAgent,
      };
    } catch (error) {
      // LLM 调用失败时回退到关键词匹配
      this.logger.warn({ error, userInput }, 'LLM intent recognition failed, falling back to keyword matching');
      return this.recognizeIntentByKeywords(userInput);
    }
  }

  /**
   * 基于关键词的意图识别 (备选方案)
   */
  private recognizeIntentByKeywords(userInput: string): IntentResult {
    const normalizedInput = userInput.toLowerCase();
    const scores: Record<string, number> = {};

    for (const [intent, keywords] of Object.entries(INTENT_KEYWORDS)) {
      let matchCount = 0;
      for (const keyword of keywords) {
        if (normalizedInput.includes(keyword.toLowerCase())) {
          matchCount++;
        }
      }
      scores[intent] = matchCount / keywords.length;
    }

    let bestIntent = 'unknown';
    let bestScore = 0;

    for (const [intent, score] of Object.entries(scores)) {
      if (score > bestScore) {
        bestScore = score;
        bestIntent = intent;
      }
    }

    const confidence = bestScore;
    const suggestedAgent = confidence >= CONFIDENCE_THRESHOLD
      ? (bestIntent as AgentType)
      : undefined;

    const entities = this.extractEntities(userInput);

    return {
      intent: bestIntent,
      confidence,
      entities,
      suggestedAgent,
    };
  }

  /**
   * 提取实体信息
   */
  private extractEntities(userInput: string): Record<string, unknown> {
    const entities: Record<string, unknown> = {};

    // 提取时间表达式 (简化实现)
    const timePatterns = [
      /(\d{1,2})[点时]/g,
      /((?:上|下|今|明)[\u4e00-\u9fa5]*)/g,
      /(\d{1,2})[月/](\d{1,2})[日号]?/g,
    ];

    const times: string[] = [];
    for (const pattern of timePatterns) {
      const matches = Array.from(userInput.matchAll(pattern));
      for (const match of matches) {
        times.push(match[0]);
      }
    }
    if (times.length > 0) {
      entities.time = times;
    }

    // 提取数字
    const numberPattern = /\d+/g;
    const numbers = userInput.match(numberPattern);
    if (numbers) {
      entities.numbers = numbers.map(Number);
    }

    return entities;
  }

  /**
   * 路由到对应的 Agent
   */
  async route(
    context: SessionContext,
    intent: IntentResult
  ): Promise<AgentResult> {
    const { userInput, sessionId, userId } = context;
    const taskId = randomUUID();

    this.logger.info({
      taskId,
      sessionId,
      userId,
      intent: intent.intent,
      confidence: intent.confidence,
    }, 'Routing task to agent');

    if (!intent.suggestedAgent) {
      // 意图不明确，返回错误
      return {
        isSuccess: false,
        taskId,
        errorCode: 'INTENT_UNCERTAIN',
        message: '无法确定您的意图，请尝试更具体的描述',
      };
    }

    // 通过编排器调用对应的领域 Agent
    const result = await agentOrchestrator.dispatch(context, intent.suggestedAgent);

    // 确保返回结果包含 taskId
    return {
      ...result,
      taskId: result.taskId || taskId,
    };
  }

  /**
   * 拆解复杂任务为子任务
   */
  decomposeTask(userInput: string): { steps: string[]; parallel: boolean[] } {
    // 简化实现：检测是否包含多个动作
    const separators = ['然后', '接着', '再', 'and then', 'after that'];
    const hasParallel = userInput.includes('同时') || userInput.includes('并行');

    const steps = userInput
      .split(new RegExp(`[${separators.join('')}]`))
      .map((s) => s.trim())
      .filter((s) => s.length > 0);

    return {
      steps,
      parallel: steps.map(() => hasParallel),
    };
  }
}

// 导出单例
export const routerAgent = new RouterAgent();
