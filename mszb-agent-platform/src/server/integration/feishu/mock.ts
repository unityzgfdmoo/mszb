/**
 * 飞书 (Feishu/Lark) Mock Provider
 *
 * 这是一个模拟实现，用于开发阶段测试
 * 真实接入时请替换为飞书 SDK
 */

import { randomUUID } from 'crypto';

// 飞书用户信息 (Mock)
export interface FeishuUser {
  openId: string;
  unionId?: string;
  name: string;
  avatar?: string;
  email?: string;
  tenantKey?: string;
}

// 飞书消息 (Mock)
export interface FeishuMessage {
  messageId: string;
  msgType: 'text' | 'image' | 'card' | 'post';
  content: string;
  fromUser: string;
  chatId?: string;
  timestamp: number;
}

// Mock 配置
const MOCK_CONFIG = {
  enabled: process.env.FEISHU_MOCK_ENABLED === 'true',
  appId: process.env.FEISHU_APP_ID ?? 'mock_app_id',
  appSecret: process.env.FEISHU_APP_SECRET ?? 'mock_app_secret',
};

/**
 * Mock 飞书 API
 */
export class MockFeishuAPI {
  /**
   * 获取 Mock 用户信息
   */
  static getMockUser(openId?: string): FeishuUser {
    const mockUsers: Record<string, FeishuUser> = {
      demo_user: {
        openId: 'demo_user',
        unionId: 'union_demo_user',
        name: '演示用户',
        avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=feishu_demo',
        email: 'demo@feishu.demo',
        tenantKey: 'mock_tenant',
      },
      admin: {
        openId: 'admin',
        unionId: 'union_admin',
        name: '管理员',
        avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=feishu_admin',
        email: 'admin@feishu.demo',
        tenantKey: 'mock_tenant',
      },
    };

    return mockUsers[openId ?? 'demo_user'] ?? mockUsers.demo_user;
  }

  /**
   * 发送消息 (Mock)
   */
  static async sendMessage(message: FeishuMessage): Promise<{ code: number; msg: string }> {
    console.log('[MockFeishu] Sending message:', message);
    return { code: 0, msg: 'success' };
  }

  /**
   * 发送互动卡片 (Mock)
   */
  static async sendInteractiveCard(
    openId: string,
    cardContent: object
  ): Promise<{ code: number; msg: string }> {
    console.log('[MockFeishu] Sending interactive card to:', openId);
    return { code: 0, msg: 'success' };
  }

  /**
   * OAuth 回调 (Mock) - 生成模拟的用户信息
   */
  static handleOAuthCallback(code: string): FeishuUser {
    console.log('[MockFeishu] OAuth callback with code:', code);
    return this.getMockUser('demo_user');
  }
}

/**
 * 飞书集成接口 (统一抽象)
 */
export class FeishuIntegration {
  private mockMode: boolean;

  constructor() {
    this.mockMode = MOCK_CONFIG.enabled || !process.env.FEISHU_APP_ID;
  }

  /**
   * 获取用户信息
   */
  async getUser(openId: string): Promise<FeishuUser> {
    if (this.mockMode) {
      return MockFeishuAPI.getMockUser(openId);
    }
    // TODO: 真实实现调用飞书 API
    return MockFeishuAPI.getMockUser(openId);
  }

  /**
   * 发送消息
   */
  async sendMessage(message: FeishuMessage): Promise<boolean> {
    if (this.mockMode) {
      const result = await MockFeishuAPI.sendMessage(message);
      return result.code === 0;
    }
    // TODO: 真实实现
    return true;
  }

  /**
   * 发送审批卡片 (用于 HITL 审批)
   */
  async sendApprovalCard(
    openId: string,
    approvalId: string,
    taskDescription: string
  ): Promise<boolean> {
    if (this.mockMode) {
      const cardContent = {
        schema: 'interactive',
        body: {
          elements: [
            { tag: 'markdown', content: `🤖 **AI 操作需要您确认**\n\n操作: ${taskDescription}\n\n请在 30 分钟内确认是否允许执行` },
            { tag: 'action', actions: [
              { tag: 'button', text: '✅ 允许', type: 'primary', value: { action: 'approve', approvalId } },
              { tag: 'button', text: '❌ 拒绝', type: 'danger', value: { action: 'reject', approvalId } },
            ]},
          ],
        },
      };
      const result = await MockFeishuAPI.sendInteractiveCard(openId, cardContent);
      return result.code === 0;
    }
    // TODO: 真实实现
    return true;
  }

  /**
   * 发送欢迎消息
   */
  async sendWelcomeMessage(openId: string): Promise<boolean> {
    if (this.mockMode) {
      const result = await MockFeishuAPI.sendInteractiveCard(openId, {
        schema: 'interactive',
        body: {
          elements: [
            { tag: 'markdown', content: '👋 **欢迎使用智能办公助手**\n\n您好！我可以帮您处理日程、数据查询、文档生成等办公任务。\n\n试试对我说："帮我安排明天下午3点开会"' },
          ],
        },
      });
      return result.code === 0;
    }
    return true;
  }
}

// 导出单例
export const feishuIntegration = new FeishuIntegration();

/**
 * OAuth 路由帮助函数
 */
export async function handleFeishuOAuth(code: string) {
  if (MOCK_CONFIG.enabled || !process.env.FEISHU_APP_ID) {
    return MockFeishuAPI.handleOAuthCallback(code);
  }
  // TODO: 真实实现
  return MockFeishuAPI.handleOAuthCallback(code);
}
