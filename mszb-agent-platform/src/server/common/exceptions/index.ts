import { ErrorCode } from '@/types/api';

// 应用错误基类
export class AppError extends Error {
  constructor(
    public readonly code: number,
    message: string,
    public readonly details?: unknown
  ) {
    super(message);
    this.name = 'AppError';
  }
}

// 业务异常
export class BusinessException extends AppError {
  constructor(message: string, code: number = ErrorCode.BAD_REQUEST) {
    super(code, message);
    this.name = 'BusinessException';
  }
}

// 参数异常
export class InvalidParameterException extends AppError {
  constructor(message: string, details?: unknown) {
    super(ErrorCode.INVALID_PARAMETER, message, details);
    this.name = 'InvalidParameterException';
  }
}

// 认证异常
export class AuthenticationException extends AppError {
  constructor(message: string = 'Authentication required') {
    super(ErrorCode.UNAUTHORIZED, message);
    this.name = 'AuthenticationException';
  }
}

// 权限异常
export class AccessDeniedException extends AppError {
  constructor(message: string = 'Access denied') {
    super(ErrorCode.FORBIDDEN, message);
    this.name = 'AccessDeniedException';
  }
}

// 资源不存在
export class ResourceNotFoundException extends AppError {
  constructor(resource: string, id?: string) {
    const message = id ? `${resource} ${id} not found` : `${resource} not found`;
    super(ErrorCode.NOT_FOUND, message);
    this.name = 'ResourceNotFoundException';
  }
}

// 会话异常
export class SessionException extends AppError {
  constructor(message: string, code: number = ErrorCode.SESSION_NOT_FOUND) {
    super(code, message);
    this.name = 'SessionException';
  }
}

// Agent 执行异常
export class AgentExecutionException extends AppError {
  constructor(message: string, errorCode: number = ErrorCode.AGENT_EXECUTION_FAILED) {
    super(errorCode, message);
    this.name = 'AgentExecutionException';
  }
}

// 工具执行异常
export class ToolExecutionException extends AppError {
  constructor(message: string, toolName?: string) {
    const msg = toolName ? `Tool ${toolName} execution failed: ${message}` : message;
    super(ErrorCode.TOOL_EXECUTION_FAILED, msg);
    this.name = 'ToolExecutionException';
  }
}

// HITL 异常
export class HitlException extends AppError {
  constructor(message: string, status: 'pending' | 'rejected') {
    super(
      status === 'pending' ? ErrorCode.HITL_PENDING : ErrorCode.HITL_REJECTED,
      message
    );
    this.name = 'HitlException';
  }
}

// Sandbox 执行异常
export class SandboxException extends AppError {
  constructor(message: string) {
    super(ErrorCode.INTERNAL_ERROR, `Sandbox execution error: ${message}`);
    this.name = 'SandboxException';
  }
}
