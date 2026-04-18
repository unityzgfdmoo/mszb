import type { AgentResult, SessionContext, AgentType } from '@/types/agent';
import { calendarAgent } from '@/server/agents/domain/calendar.agent';
import { dataQueryAgent } from '@/server/agents/domain/data-query.agent';
import { documentAgent } from '@/server/agents/domain/document.agent';
import { taskAgent } from '@/server/agents/domain/task.agent';
import { emailAgent } from '@/server/agents/domain/email.agent';
import logger from '@/lib/logger';

/**
 * Agent 编排器 - 根据意图类型路由到对应的领域 Agent
 */
export class AgentOrchestrator {
  private logger = logger.child({ module: 'AgentOrchestrator' });

  /**
   * 路由到对应的领域 Agent
   */
  async dispatch(
    context: SessionContext,
    agentType: AgentType
  ): Promise<AgentResult> {
    this.logger.info({
      agentType,
      userInput: context.userInput,
    }, 'Dispatching to domain agent');

    switch (agentType) {
      case 'calendar':
        return this.handleCalendar(context);

      case 'data_query':
        return this.handleDataQuery(context);

      case 'document':
        return this.handleDocument(context);

      case 'task':
        return this.handleTask(context);

      case 'email':
        return this.handleEmail(context);

      default:
        return {
          isSuccess: false,
          errorCode: 'UNSUPPORTED_AGENT_TYPE',
          message: `不支持的 Agent 类型: ${agentType}`,
        };
    }
  }

  /**
   * 处理日历相关请求
   */
  private async handleCalendar(context: SessionContext): Promise<AgentResult> {
    try {
      return await calendarAgent.handleCreateSchedule(context);
    } catch (error) {
      this.logger.error({ error }, 'Calendar agent error');
      return {
        isSuccess: false,
        errorCode: 'CALENDAR_AGENT_ERROR',
        message: `日历处理失败: ${error instanceof Error ? error.message : '未知错误'}`,
      };
    }
  }

  /**
   * 处理数据查询请求
   */
  private async handleDataQuery(context: SessionContext): Promise<AgentResult> {
    try {
      return await dataQueryAgent.handleDataQuery(context);
    } catch (error) {
      this.logger.error({ error }, 'Data query agent error');
      return {
        isSuccess: false,
        errorCode: 'DATA_QUERY_AGENT_ERROR',
        message: `数据查询失败: ${error instanceof Error ? error.message : '未知错误'}`,
      };
    }
  }

  /**
   * 处理文档相关请求
   */
  private async handleDocument(context: SessionContext): Promise<AgentResult> {
    try {
      return await documentAgent.handleDocumentGeneration(context);
    } catch (error) {
      this.logger.error({ error }, 'Document agent error');
      return {
        isSuccess: false,
        errorCode: 'DOCUMENT_AGENT_ERROR',
        message: `文档处理失败: ${error instanceof Error ? error.message : '未知错误'}`,
      };
    }
  }

  /**
   * 处理任务相关请求
   */
  private async handleTask(context: SessionContext): Promise<AgentResult> {
    try {
      return await taskAgent.handleCreateTask(context);
    } catch (error) {
      this.logger.error({ error }, 'Task agent error');
      return {
        isSuccess: false,
        errorCode: 'TASK_AGENT_ERROR',
        message: `任务处理失败: ${error instanceof Error ? error.message : '未知错误'}`,
      };
    }
  }

  /**
   * 处理邮件相关请求
   */
  private async handleEmail(context: SessionContext): Promise<AgentResult> {
    try {
      return await emailAgent.handleSendEmail(context);
    } catch (error) {
      this.logger.error({ error }, 'Email agent error');
      return {
        isSuccess: false,
        errorCode: 'EMAIL_AGENT_ERROR',
        message: `邮件处理失败: ${error instanceof Error ? error.message : '未知错误'}`,
      };
    }
  }
}

// 导出单例
export const agentOrchestrator = new AgentOrchestrator();