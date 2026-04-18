import type { Platform, RiskLevel, ExecutionStatus, HitlStatus } from './api';

// Agent 类型
export type AgentType =
  | 'router'
  | 'calendar'
  | 'data_query'
  | 'document'
  | 'task'
  | 'email';

// 会话上下文
export interface SessionContext {
  sessionId: string;
  userId: string;
  platform: Platform;
  userInput: string;
  history: ChatMessage[];
  metadata?: Record<string, unknown>;
}

// 聊天消息
export interface ChatMessage {
  role: 'user' | 'assistant' | 'system' | 'tool';
  content: string;
  metadata?: Record<string, unknown>;
  createdAt?: Date;
}

// Agent 执行结果
export interface AgentResult {
  isSuccess: boolean;
  taskId?: string;
  message?: string;
  data?: unknown;
  errorCode?: string;
  toolCalls?: ToolCall[];
}

// 工具调用
export interface ToolCall {
  tool: string;
  input: Record<string, unknown>;
  output?: unknown;
  error?: string;
  duration?: number;
}

// 意图识别结果
export interface IntentResult {
  intent: string;
  confidence: number;
  entities?: Record<string, unknown>;
  suggestedAgent?: AgentType;
}

// 任务执行上下文
export interface TaskExecutionContext {
  taskId: string;
  userId: string;
  sessionId: string;
  userInput: string;
  intent: IntentResult;
  agentType: AgentType;
  status: ExecutionStatus;
  toolCalls: ToolCall[];
  hitlStatus?: HitlStatus;
  riskLevel?: RiskLevel;
  createdAt: Date;
  completedAt?: Date;
}

// 快照数据
export interface SessionSnapshot {
  taskId: string;
  milestone: string;
  checkpoint: {
    stepIndex: number;
    completedSteps: number;
    totalSteps: number;
  };
  context: TaskExecutionContext;
  timestamp: Date;
}

// 工具定义
export interface ToolDefinition {
  name: string;
  description?: string;
  endpoint: string;
  method: 'GET' | 'POST' | 'PUT' | 'DELETE';
  riskLevel: RiskLevel;
  authType: 'token_pass' | 'user_delegate';
  parameters?: ToolParameter[];
  headers?: Record<string, string>;
  enabled?: boolean;
}

export interface ToolParameter {
  name: string;
  type: 'string' | 'number' | 'boolean' | 'object' | 'array';
  required?: boolean;
  description?: string;
  default?: unknown;
  enum?: string[];
}

// SOP 工作流步骤
export interface WorkflowStep {
  id: string;
  agent: AgentType;
  action: string;
  dependsOn?: string[];
  onFail?: 'notify_admin' | 'rollback' | 'skip';
  parameters?: Record<string, unknown>;
}

// 工作流定义
export interface WorkflowDefinition {
  name: string;
  description?: string;
  steps: WorkflowStep[];
}
