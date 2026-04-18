import type { AgentResult, SessionContext } from '@/types/agent';
import { randomUUID } from 'crypto';

// 邮件优先级
export type EmailPriority = 'low' | 'normal' | 'high';

// 邮件对象
export interface Email {
  id: string;
  to: string[];
  cc?: string[];
  bcc?: string[];
  subject: string;
  body: string;
  priority: EmailPriority;
  attachments?: string[];
  sentAt?: Date;
  status: 'draft' | 'pending' | 'sent' | 'failed';
}

// 邮件创建配置
interface EmailConfig {
  to: string[];
  cc?: string[];
  subject: string;
  body: string;
  priority: EmailPriority;
}

// 邮件回复配置
interface ReplyConfig {
  originalEmailId: string;
  replyAll: boolean;
  body: string;
}

export class EmailAgent {
  /**
   * 从用户输入中提取邮件参数
   */
  extractEmailParams(userInput: string): EmailConfig {
    const config: EmailConfig = {
      to: [],
      subject: '',
      body: '',
      priority: 'normal',
    };

    // 提取收件人
    const toPatterns = [
      /发给(.+?)(?:，|,|$)/,
      /发送给(.+?)(?:，|,|$)/,
      /发给(.+?)说/,
      /回复(.+?)说/,
      /发邮件给(.+?)(?:，|,|$)/,
      /邮件给(.+?)(?:，|,|$)/,
    ];
    for (const pattern of toPatterns) {
      const match = userInput.match(pattern);
      if (match) {
        const recipients = match[1].split(/、|,|和/).map(s => s.trim());
        config.to = recipients.filter(r => r.length > 0);
        break;
      }
    }

    // 提取抄送人
    const ccPatterns = [
      /抄送(.+?)(?:，|,|$)/,
      /同时发送给(.+?)(?:，|,|$)/,
    ];
    for (const pattern of ccPatterns) {
      const match = userInput.match(pattern);
      if (match) {
        const ccs = match[1].split(/、|,|和/).map(s => s.trim());
        config.cc = ccs.filter(c => c.length > 0);
        break;
      }
    }

    // 提取主题
    const subjectPatterns = [
      /主题是(.+?)(?:的|，|$)/,
      /关于(.+?)的邮件/,
      /邮件主题(.+?)$/,
    ];
    for (const pattern of subjectPatterns) {
      const match = userInput.match(pattern);
      if (match) {
        config.subject = match[1];
        break;
      }
    }

    if (!config.subject) {
      // 尝试从内容中提取
      const contentMatch = userInput.match(/说[:：](.+?)$/);
      if (contentMatch) {
        config.body = contentMatch[1];
        // 如果没有主题，用内容前20字作为主题
        config.subject = config.body.substring(0, Math.min(20, config.body.length));
      }
    }

    // 提取优先级
    if (userInput.includes('紧急') || userInput.includes('重要') || userInput.includes('急')) {
      config.priority = 'high';
    } else if (userInput.includes('低优先级') || userInput.includes('不急')) {
      config.priority = 'low';
    }

    return config;
  }

  /**
   * 生成邮件内容
   */
  async generateEmailContent(config: EmailConfig): Promise<string> {
    const { subject, body } = config;

    const greeting = '您好，';
    const closing = '\n\n此致\n敬礼';

    const content = body
      ? `${greeting}\n\n${body}${closing}`
      : `${greeting}\n\n${closing}`;

    return content;
  }

  /**
   * 创建邮件草稿
   */
  async createDraft(config: EmailConfig): Promise<Email> {
    const content = await this.generateEmailContent(config);

    return {
      id: randomUUID(),
      to: config.to,
      cc: config.cc,
      subject: config.subject || '（无主题）',
      body: content,
      priority: config.priority,
      status: 'draft',
    };
  }

  /**
   * 发送邮件 (模拟)
   */
  async sendEmail(email: Email): Promise<Email> {
    // 实际应调用邮件服务 API (如 SendGrid, 飞书邮件, 企业邮箱等)
    console.log(`Sending email: ${email.subject} to ${email.to.join(', ')}`);

    return {
      ...email,
      status: 'sent',
      sentAt: new Date(),
    };
  }

  /**
   * 回复邮件
   */
  async replyEmail(config: ReplyConfig): Promise<Email> {
    const { originalEmailId, replyAll, body } = config;

    // 模拟获取原邮件
    const originalEmail: Email = {
      id: originalEmailId,
      to: ['sender@example.com'],
      subject: 'Re: 原邮件主题',
      body: '原邮件内容',
      priority: 'normal',
      status: 'sent',
    };

    const replyEmail: Email = {
      id: randomUUID(),
      to: replyAll ? [originalEmail.to[0], ...(originalEmail.cc || [])] : [originalEmail.to[0]],
      subject: `Re: ${originalEmail.subject}`,
      body: body,
      priority: originalEmail.priority,
      status: 'draft',
    };

    return replyEmail;
  }

  /**
   * 处理邮件发送请求
   */
  async handleSendEmail(context: SessionContext): Promise<AgentResult> {
    const { userInput } = context;

    const config = this.extractEmailParams(userInput);

    if (config.to.length === 0) {
      return {
        isSuccess: false,
        errorCode: 'EMAIL_RECIPIENT_MISSING',
        message: '请提供收件人信息，例如"发邮件给张三"',
      };
    }

    if (!config.subject && !config.body) {
      return {
        isSuccess: false,
        errorCode: 'EMAIL_CONTENT_MISSING',
        message: '请提供邮件主题或内容',
      };
    }

    try {
      const email = await this.createDraft(config);

      // L3 风险的操作，需要 HITL，这里直接发送模拟
      const sentEmail = await this.sendEmail(email);

      return {
        isSuccess: true,
        taskId: sentEmail.id,
        message: `邮件已发送给 ${config.to.join('、')}`,
        data: { email: sentEmail },
      };
    } catch (error) {
      return {
        isSuccess: false,
        errorCode: 'EMAIL_SEND_FAILED',
        message: `发送邮件失败: ${error instanceof Error ? error.message : '未知错误'}`,
      };
    }
  }

  /**
   * 处理邮件草稿请求
   */
  async handleDraftEmail(context: SessionContext): Promise<AgentResult> {
    const { userInput } = context;

    const config = this.extractEmailParams(userInput);

    try {
      const email = await this.createDraft(config);

      return {
        isSuccess: true,
        taskId: email.id,
        message: '已为您生成邮件草稿',
        data: {
          email,
          preview: `收件人: ${email.to.join('、')}\n主题: ${email.subject}\n\n${email.body}`,
        },
      };
    } catch (error) {
      return {
        isSuccess: false,
        errorCode: 'EMAIL_DRAFT_FAILED',
        message: `生成邮件草稿失败: ${error instanceof Error ? error.message : '未知错误'}`,
      };
    }
  }

  /**
   * 处理邮件回复请求
   */
  async handleReplyEmail(context: SessionContext): Promise<AgentResult> {
    const { userInput, metadata } = context;

    // 从元数据中获取原邮件 ID
    const originalEmailId = metadata?.originalEmailId as string;

    if (!originalEmailId) {
      return {
        isSuccess: false,
        errorCode: 'EMAIL_REPLY_MISSING_ORIGINAL',
        message: '无法获取原邮件信息，请先提供要回复的邮件',
      };
    }

    const replyAll = userInput.includes('回复全部') || userInput.includes('回复所有人');

    // 提取回复内容
    const bodyMatch = userInput.match(/说[:：](.+?)$/);
    const body = bodyMatch ? bodyMatch[1] : userInput;

    try {
      const replyEmail = await this.replyEmail({
        originalEmailId,
        replyAll,
        body,
      });

      return {
        isSuccess: true,
        taskId: replyEmail.id,
        message: '已生成回复邮件',
        data: { email: replyEmail },
      };
    } catch (error) {
      return {
        isSuccess: false,
        errorCode: 'EMAIL_REPLY_FAILED',
        message: `生成回复失败: ${error instanceof Error ? error.message : '未知错误'}`,
      };
    }
  }
}

export const emailAgent = new EmailAgent();
