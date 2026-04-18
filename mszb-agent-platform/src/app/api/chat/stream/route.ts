import { NextRequest, NextResponse } from 'next/server';
import { routerAgent } from '@/server/agents/router/router.agent';
import { documentAgent } from '@/server/agents/domain/document.agent';
import { calendarAgent } from '@/server/agents/domain/calendar.agent';
import { dataQueryAgent } from '@/server/agents/domain/data-query.agent';
import { taskAgent } from '@/server/agents/domain/task.agent';
import { emailAgent } from '@/server/agents/domain/email.agent';
import { maskPii } from '@/server/security/pii';
import { chat, buildGeneralPrompt } from '@/lib/llm';
import { randomUUID } from 'crypto';
import type { SessionContext } from '@/types/agent';

/**
 * SSE 流式聊天接口
 *
 * POST /api/chat/stream
 * Body: { sessionId, content }
 *
 * Response: text/event-stream
 */

export async function POST(request: NextRequest) {
  const body = await request.json();
  const { sessionId, content } = body;

  if (!sessionId || !content) {
    return NextResponse.json({ code: 400, message: 'Missing parameters' }, { status: 400 });
  }

  const userId = 'test_user';
  const taskId = randomUUID();
  const conversationId = `conv_${randomUUID().substring(0, 8)}`;

  // 创建 SSE 流
  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const sendEvent = (event: string, data: unknown) => {
        const message = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
        controller.enqueue(encoder.encode(message));
      };

      const sendStreamText = async (text: string) => {
        sendEvent('ai_start', { message: text });
        for (let i = 0; i < text.length; i++) {
          const partial = text.substring(0, i + 1);
          sendEvent('ai_token', { token: text[i], partial });
          await new Promise(resolve => setTimeout(resolve, 15));
        }
      };

      try {
        // 1. 发送开始事件
        sendEvent('start', { taskId, sessionId });
        sendEvent('session', { conversationId });
        sendEvent('user_message', { content: maskPii(content) });

        // 2. 识别意图
        sendEvent('thinking', { message: '正在分析您的意图...' });
        const intentResult = await routerAgent.recognizeIntent(content);
        sendEvent('intent', { intent: intentResult.intent, confidence: intentResult.confidence });

        // 3. 根据意图调用对应的 Agent
        const sessionContext: SessionContext = {
          sessionId: conversationId,
          userId,
          platform: 'web',
          userInput: content,
          history: [],
        };

        sendEvent('thinking', { message: `正在调用 ${intentResult.intent} Agent...` });

        let result;
        switch (intentResult.intent) {
          case 'document':
            result = await documentAgent.handleDocumentGeneration(sessionContext);
            break;
          case 'calendar':
            result = await calendarAgent.handleCreateSchedule(sessionContext);
            break;
          case 'task':
            result = await taskAgent.handleTask(sessionContext);
            break;
          case 'email':
            result = await emailAgent.handleSendEmail(sessionContext);
            break;
          case 'data_query':
            result = await dataQueryAgent.handleDataQuery(sessionContext);
            break;
          default:
            // 使用 LLM 进行智能对话
            sendEvent('thinking', { message: '正在思考...' });
            try {
              const messages = buildGeneralPrompt(content, []);
              const response = await chat(messages, { temperature: 0.8 });
              result = {
                isSuccess: true,
                message: response.content,
                data: null,
              };
            } catch (error) {
              result = {
                isSuccess: false,
                message: '抱歉，AI 服务暂时不可用',
                data: null,
              };
            }
        }

        // 4. 发送结果
        if (result.isSuccess) {
          // 从 result.data 中提取内容（如果是文档生成）
          let responseText = result.message || '处理完成';
          if (result.data && typeof result.data === 'object') {
            const data = result.data as any;
            if (data.content) {
              responseText = data.content;
            } else if (data.message) {
              responseText = data.message;
            }
          }

          await sendStreamText(responseText);

          sendEvent('ai_complete', {
            fullMessage: responseText,
            taskId,
            intent: intentResult.intent,
            agentType: intentResult.intent,
          });
        } else {
          await sendStreamText(`处理失败：${result.message || '未知错误'}`);
          sendEvent('error', { message: result.message });
        }

        sendEvent('end', {});
        controller.close();

      } catch (error) {
        const errorMessage = error instanceof Error ? error.message : 'Unknown error';
        sendEvent('error', { message: errorMessage });
        controller.close();
      }
    }
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      'Connection': 'keep-alive',
    },
  });
}
