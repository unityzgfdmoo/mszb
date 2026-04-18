/**
 * 企业微信 Mock Provider
 *
 * 这是一个模拟实现，用于开发阶段测试
 * 真实接入时请替换为企业微信 SDK
 */

import { randomUUID } from 'crypto';

// 企业微信用户信息 (Mock)
export interface WeChatWorkUser {
  userId: string;
  name: string;
  avatar?: string;
  department?: number[];
  position?: string;
  mobile?: string;
  email?: string;
}

// 企业微信消息 (Mock)
export interface WeChatWorkMessage {
  msgId: string;
  msgType: 'text' | 'image' | 'card';
  content: string;
  fromUser: string;
  toUser: string;
  timestamp: number;
}

// Mock 配置
const MOCK_CONFIG = {
  enabled: process.env.WECOM_MOCK_ENABLED === 'true',
  corpId: process.env.WECOM_CORP_ID ?? 'mock_corp_id',
  agentId: process.env.WECOM_AGENT_ID ?? 'mock_agent_id',
};

/**
 * Mock 企业微信 API
 */
export class MockWeChatWorkAPI {
  /**
   * 获取 Mock 用户信息
   */
  static getMockUser(userId?: string): WeChatWorkUser {
    const mockUsers: Record<string, WeChatWorkUser> = {
      demo_user: {
        userId: 'demo_user',
        name: '演示用户',
        avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=demo',
        department: [1],
        position: '产品经理',
        mobile: '138****5678',
        email: 'demo@example.com',
      },
      admin: {
        userId: 'admin',
        name: '管理员',
        avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=admin',
        department: [1],
        position: '系统管理员',
        mobile: '139****8765',
        email: 'admin@example.com',
      },
    };

    return mockUsers[userId ?? 'demo_user'] ?? mockUsers.demo_user;
  }

  /**
   * 发送应用消息 (Mock)
   */
  static async sendMessage(message: WeChatWorkMessage): Promise<{ errcode: number; errmsg: string }> {
    console.log('[MockWeChatWork] Sending message:', message);
    return { errcode: 0, errmsg: 'ok' };
  }

  /**
   * 发送文本卡片 (Mock)
   */
  static async sendTextCard(
    toUser: string,
    title: string,
    description: string,
    url?: string
  ): Promise<{ errcode: number; errmsg: string }> {
    console.log('[MockWeChatWork] Sending text card to:', toUser, { title, description, url });
    return { errcode: 0, errmsg: 'ok' };
  }

  /**
   * OAuth 回调 (Mock) - 生成模拟的用户信息
   */
  static handleOAuthCallback(code: string): WeChatWorkUser {
    console.log('[MockWeChatWork] OAuth callback with code:', code);
    // 在真实实现中，这里会用 code 换取用户信息
    return this.getMockUser('demo_user');
  }

  /**
   * 验证签名 (Mock)
   */
  static verifySignature(signature: string, timestamp: string, nonce: string, encryptStr?: string): boolean {
    // 在真实实现中，需要用企业的 Secret 来验证签名
    return true;
  }
}

/**
 * 企业微信集成接口 (统一抽象)
 * 无论真实接入还是 Mock，都通过这个接口调用
 */
export class WeChatWorkIntegration {
  private mockMode: boolean;

  constructor() {
    this.mockMode = MOCK_CONFIG.enabled || !process.env.WECOM_CORP_ID;
  }

  /**
   * 获取用户信息
   */
  async getUser(userId: string): Promise<WeChatWorkUser> {
    if (this.mockMode) {
      return MockWeChatWorkAPI.getMockUser(userId);
    }
    // TODO: 真实实现调用企业微信 API
    // const accessToken = await this.getAccessToken();
    // return this.fetchUserInfo(accessToken, userId);
    return MockWeChatWorkAPI.getMockUser(userId);
  }

  /**
   * 发送消息
   */
  async sendMessage(message: WeChatWorkMessage): Promise<boolean> {
    if (this.mockMode) {
      const result = await MockWeChatWorkAPI.sendMessage(message);
      return result.errcode === 0;
    }
    // TODO: 真实实现
    return true;
  }

  /**
   * 发送审批卡片 (用于 HITL 审批)
   */
  async sendApprovalCard(
    userId: string,
    approvalId: string,
    taskDescription: string
  ): Promise<boolean> {
    if (this.mockMode) {
      const result = await MockWeChatWorkAPI.sendTextCard(
        userId,
        '🤖 AI 操作需要您确认',
        `操作: ${taskDescription}\n\n请在 30 分钟内确认是否允许执行`,
        `${process.env.NEXTAUTH_URL}/approvals/${approvalId}`
      );
      return result.errcode === 0;
    }
    // TODO: 真实实现，调用企业微信应用消息接口
    return true;
  }

  /**
   * 发送欢迎消息
   */
  async sendWelcomeMessage(userId: string): Promise<boolean> {
    if (this.mockMode) {
      const result = await MockWeChatWorkAPI.sendTextCard(
        userId,
        '👋 欢迎使用智能办公助手',
        '您好！我可以帮您处理日程、数据查询、文档生成等办公任务。\n\n试试对我说："帮我安排明天下午3点开会"',
        `${process.env.NEXTAUTH_URL}`
      );
      return result.errcode === 0;
    }
    return true;
  }
}

// 导出单例
export const wechatWorkIntegration = new WeChatWorkIntegration();

/**
 * OAuth 路由帮助函数
 * 在 /api/auth/wecom/callback 中使用
 */
export async function handleWeChatWorkOAuth(code: string) {
  if (MOCK_CONFIG.enabled || !process.env.WECOM_CORP_ID) {
    return MockWeChatWorkAPI.handleOAuthCallback(code);
  }
  // TODO: 真实实现
  return MockWeChatWorkAPI.handleOAuthCallback(code);
}
