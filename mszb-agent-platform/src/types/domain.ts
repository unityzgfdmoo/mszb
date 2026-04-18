// 领域类型

// 用户
export interface User {
  id: string;
  externalId?: string;
  platform?: string;
  name?: string;
  avatar?: string;
  email?: string;
  createdAt: Date;
  updatedAt: Date;
}

// 会话
export interface Conversation {
  id: string;
  userId: string;
  platform: string;
  sessionId: string;
  status: 'active' | 'closed';
  createdAt: Date;
  updatedAt: Date;
}

// 消息
export interface Message {
  id: string;
  conversationId: string;
  role: 'user' | 'assistant' | 'system' | 'tool';
  content: string;
  metadata?: Record<string, unknown>;
  createdAt: Date;
}

// Agent 执行日志
export interface AgentExecutionLog {
  id: string;
  taskId: string;
  userId: string;
  agentType: string;
  userPrompt?: string;
  agentThought?: string;
  toolCalls?: unknown;
  toolResults?: unknown;
  riskLevel?: string;
  hitlStatus?: string;
  status: string;
  errorMsg?: string;
  createdAt: Date;
  completedAt?: Date;
}

// 工具
export interface Tool {
  id: string;
  name: string;
  description?: string;
  endpoint: string;
  method: string;
  riskLevel: string;
  authType: string;
  parameters?: unknown;
  headers?: unknown;
  enabled: boolean;
  createdAt: Date;
  updatedAt: Date;
}

// HITL 审批
export interface HitlApproval {
  id: string;
  executionLogId: string;
  riskLevel: string;
  action: string;
  operatorId?: string;
  comment?: string;
  createdAt: Date;
  expiresAt: Date;
}

// 审计日志
export interface AuditLog {
  id: string;
  userId?: string;
  action: string;
  resource: string;
  resourceId?: string;
  requestId?: string;
  requestData?: unknown;
  responseData?: unknown;
  ipAddress?: string;
  userAgent?: string;
  createdAt: Date;
}
