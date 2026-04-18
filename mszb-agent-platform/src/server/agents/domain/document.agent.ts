import type { AgentResult, SessionContext } from '@/types/agent';
import { randomUUID } from 'crypto';
import { chat, buildDocumentPrompt } from '@/lib/llm';
import logger from '@/lib/logger';

// 文档类型
export type DocumentType = 'meeting_notes' | 'weekly_report' | 'business_email' | 'official_document';

// 文档生成配置
interface DocumentConfig {
  type: DocumentType;
  title?: string;
  content?: string;
  keywords?: string[];
  tone?: 'formal' | 'casual' | 'friendly';
}

// 会议纪要配置
interface MeetingNotesConfig extends DocumentConfig {
  type: 'meeting_notes';
  meetingTitle: string;
  date: Date;
  attendees?: string[];
  decisions?: string[];
  actionItems?: string[];
}

// 周报配置
interface WeeklyReportConfig extends DocumentConfig {
  type: 'weekly_report';
  weekStart: Date;
  weekEnd: Date;
  department?: string;
  achievements?: string[];
  challenges?: string[];
  nextWeekPlans?: string[];
}

// 邮件配置
interface EmailConfig extends DocumentConfig {
  type: 'business_email';
  to: string[];
  cc?: string[];
  subject: string;
  body: string;
  priority?: 'low' | 'normal' | 'high';
}

export class DocumentAgent {
  /**
   * 从用户输入中提取文档生成参数
   */
  extractDocumentParams(userInput: string): DocumentConfig {
    const config: DocumentConfig = {
      type: 'meeting_notes',
      keywords: [],
    };

    // 检测文档类型
    if (userInput.includes('会议纪要') || userInput.includes('会议记录')) {
      config.type = 'meeting_notes';
    } else if (userInput.includes('周报') || userInput.includes('周总结')) {
      config.type = 'weekly_report';
    } else if (userInput.includes('邮件') || userInput.includes('邮件草稿')) {
      config.type = 'business_email';
    } else if (userInput.includes('公文') || userInput.includes('正式文档')) {
      config.type = 'official_document';
    }

    // 提取关键词
    const keywordPatterns = [
      /关于(.+?)的/,
      /(.+?)相关/,
      /(.+?)主题/,
    ];
    for (const pattern of keywordPatterns) {
      const match = userInput.match(pattern);
      if (match) {
        config.keywords?.push(match[1]);
      }
    }

    // 提取标题
    const titlePatterns = [
      /生成(.+?)的?会议纪要/,
      /撰写(.+?)的?周报/,
      /写(.+?)的?邮件/,
    ];
    for (const pattern of titlePatterns) {
      const match = userInput.match(pattern);
      if (match) {
        config.title = match[1];
        break;
      }
    }

    return config;
  }

  /**
   * 生成会议纪要
   */
  async generateMeetingNotes(config: MeetingNotesConfig): Promise<string> {
    const { meetingTitle, date, attendees = [], decisions = [], actionItems = [] } = config;

    const dateStr = date.toLocaleDateString('zh-CN');
    const attendeeStr = attendees.length > 0 ? attendees.join('、') : '未指定';

    const content = `
# ${meetingTitle || '会议纪要'}

**会议时间**: ${dateStr}
**参会人员**: ${attendeeStr}

## 会议内容

（待补充）

## 决议事项

${decisions.length > 0 ? decisions.map((d, i) => `${i + 1}. ${d}`).join('\n') : '（暂无）'}

## 行动项

${actionItems.length > 0 ? actionItems.map((a, i) => `${i + 1}. ${a}`).join('\n') : '（暂无）'}

---
生成时间: ${new Date().toLocaleString('zh-CN')}
    `.trim();

    return content;
  }

  /**
   * 生成周报
   */
  async generateWeeklyReport(config: WeeklyReportConfig): Promise<string> {
    const { weekStart, weekEnd, department = '通用', achievements = [], challenges = [], nextWeekPlans = [] } = config;

    const startStr = weekStart.toLocaleDateString('zh-CN');
    const endStr = weekEnd.toLocaleDateString('zh-CN');

    const content = `
# ${department}周报

**汇报周期**: ${startStr} - ${endStr}

## 本周工作成果

${achievements.length > 0 ? achievements.map((a, i) => `${i + 1}. ${a}`).join('\n') : '（暂无）'}

## 存在问题与挑战

${challenges.length > 0 ? challenges.map((c, i) => `${i + 1}. ${c}`).join('\n') : '（暂无）'}

## 下周工作计划

${nextWeekPlans.length > 0 ? nextWeekPlans.map((p, i) => `${i + 1}. ${p}`).join('\n') : '（暂无）'}

---
生成时间: ${new Date().toLocaleString('zh-CN')}
    `.trim();

    return content;
  }

  /**
   * 生成商务邮件
   */
  async generateEmail(config: EmailConfig): Promise<{ subject: string; body: string }> {
    const { to, cc = [], subject, body, priority = 'normal' } = config;

    const priorityLabel = priority === 'high' ? '【高优先级】' : priority === 'low' ? '【低优先级】' : '';

    const emailBody = `
${priorityLabel}${subject}

收件人: ${to.join('、')}
${cc.length > 0 ? `抄送: ${cc.join('、')}` : ''}

---

${body}

---
此邮件由智能办公助手自动生成
    `.trim();

    return {
      subject: `${priorityLabel}${subject}`,
      body: emailBody,
    };
  }

  private log = logger.child({ module: 'DocumentAgent' });

  /**
   * 处理文档生成请求 (使用 LLM)
   */
  async handleDocumentGeneration(context: SessionContext): Promise<AgentResult> {
    const { userInput } = context;
    const config = this.extractDocumentParams(userInput);

    try {
      // 根据文档类型构建 prompt
      const messages = buildDocumentPrompt(userInput, config.type);

      this.log.info({ userInput, docType: config.type }, 'Generating document with LLM');

      // 调用 LLM 生成文档
      const response = await chat(messages, {
        temperature: 0.7,
        maxTokens: 4096,
      });

      const content = response.content;
      const documentId = randomUUID();

      let message: string;
      switch (config.type) {
        case 'meeting_notes':
          message = '已为您生成会议纪要';
          break;
        case 'weekly_report':
          message = '已为您生成周报';
          break;
        case 'business_email':
          message = '已为您生成邮件草稿';
          break;
        default:
          message = '已为您生成文档';
      }

      this.log.info({ documentId, contentLength: content.length }, 'Document generated');

      return {
        isSuccess: true,
        message,
        data: { documentId, content, type: config.type },
      };
    } catch (error) {
      this.log.error({ error }, 'Document generation failed');
      return {
        isSuccess: false,
        errorCode: 'DOCUMENT_GENERATION_FAILED',
        message: `文档生成失败: ${error instanceof Error ? error.message : '未知错误'}`,
      };
    }
  }
}

export const documentAgent = new DocumentAgent();
