// API 相关类型

export interface ApiResponse<T = unknown> {
  code: number;
  message: string;
  data?: T;
  request_id?: string;
  timestamp: number;
}

export interface PageParams {
  page?: number;
  page_size?: number;
}

export interface PageResult<T> {
  items: T[];
  total: number;
  page: number;
  page_size: number;
  total_pages: number;
}

// 错误码定义
export enum ErrorCode {
  SUCCESS = 0,
  // 通用错误 1xxxx
  BAD_REQUEST = 40001,
  UNAUTHORIZED = 40002,
  FORBIDDEN = 40003,
  NOT_FOUND = 40004,
  INTERNAL_ERROR = 50001,
  SERVICE_UNAVAILABLE = 50002,

  // 业务错误 2xxxx
  SESSION_NOT_FOUND = 20001,
  SESSION_EXPIRED = 20002,
  AGENT_EXECUTION_FAILED = 20003,
  TOOL_NOT_FOUND = 20004,
  TOOL_EXECUTION_FAILED = 20005,
  WORKFLOW_NOT_FOUND = 20006,
  HITL_PENDING = 20007,
  HITL_REJECTED = 20008,

  // 验证错误 3xxxx
  INVALID_PARAMETER = 30001,
  MISSING_PARAMETER = 30002,
  PARAMETER_TOO_LONG = 30003,
}

// 平台类型
export type Platform = 'wecom' | 'feishu' | 'dingtalk';

// 风险等级
export type RiskLevel = 'L1' | 'L2' | 'L3' | 'L4';

// HITL 状态
export type HitlStatus = 'pending' | 'approved' | 'rejected';

// Agent 执行状态
export type ExecutionStatus = 'running' | 'completed' | 'failed';
