-- 用户表
CREATE TABLE IF NOT EXISTS "user" (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    "external_id" TEXT UNIQUE,
    platform TEXT,
    name TEXT,
    avatar TEXT,
    email TEXT,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW(),
    deleted BOOLEAN DEFAULT FALSE,
    version INTEGER DEFAULT 0
);

-- 会话表
CREATE TABLE IF NOT EXISTS "conversation" (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    user_id TEXT NOT NULL,
    platform TEXT NOT NULL,
    session_id TEXT UNIQUE NOT NULL,
    status TEXT DEFAULT 'active',
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW(),
    deleted BOOLEAN DEFAULT FALSE
);

-- 消息表
CREATE TABLE IF NOT EXISTS "message" (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    conversation_id TEXT NOT NULL,
    role TEXT NOT NULL,
    content TEXT NOT NULL,
    metadata JSONB,
    created_at TIMESTAMP DEFAULT NOW()
);

-- Agent执行日志表
CREATE TABLE IF NOT EXISTS "agent_execution_log" (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    task_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    agent_type TEXT NOT NULL,
    user_prompt TEXT,
    agent_thought TEXT,
    tool_calls JSONB,
    tool_results JSONB,
    risk_level TEXT,
    hitl_status TEXT,
    status TEXT DEFAULT 'running',
    error_msg TEXT,
    created_at TIMESTAMP DEFAULT NOW(),
    completed_at TIMESTAMP
);

-- 工具注册表
CREATE TABLE IF NOT EXISTS "tool" (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    name TEXT UNIQUE NOT NULL,
    description TEXT,
    endpoint TEXT NOT NULL,
    method TEXT NOT NULL,
    risk_level TEXT DEFAULT 'L1',
    auth_type TEXT DEFAULT 'token_pass',
    parameters JSONB,
    headers JSONB,
    enabled BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);

-- 工作流表
CREATE TABLE IF NOT EXISTS "workflow" (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    name TEXT NOT NULL,
    description TEXT,
    definition JSONB NOT NULL,
    enabled BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);

-- HITL审批记录表
CREATE TABLE IF NOT EXISTS "hitl_approval" (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    execution_log_id TEXT NOT NULL,
    risk_level TEXT NOT NULL,
    action TEXT NOT NULL,
    operator_id TEXT,
    comment TEXT,
    created_at TIMESTAMP DEFAULT NOW(),
    expires_at TIMESTAMP NOT NULL
);

-- 审计日志表
CREATE TABLE IF NOT EXISTS "audit_log" (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    user_id TEXT,
    action TEXT NOT NULL,
    resource TEXT NOT NULL,
    resource_id TEXT,
    request_id TEXT,
    request_data JSONB,
    response_data JSONB,
    ip_address TEXT,
    user_agent TEXT,
    created_at TIMESTAMP DEFAULT NOW()
);

-- 创建索引
CREATE INDEX IF NOT EXISTS idx_user_external_id ON "user"("external_id");
CREATE INDEX IF NOT EXISTS idx_user_platform ON "user"(platform);
CREATE INDEX IF NOT EXISTS idx_conversation_user_time ON "conversation"(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_conversation_status ON "conversation"(status);
CREATE INDEX IF NOT EXISTS idx_message_conversation_time ON "message"(conversation_id, created_at);
CREATE INDEX IF NOT EXISTS idx_agent_task_id ON "agent_execution_log"(task_id);
CREATE INDEX IF NOT EXISTS idx_agent_user_time ON "agent_execution_log"(user_id, created_at);
CREATE INDEX IF NOT EXISTS idx_agent_status ON "agent_execution_log"(status);
CREATE INDEX IF NOT EXISTS idx_agent_hitl ON "agent_execution_log"(hitl_status);
CREATE INDEX IF NOT EXISTS idx_tool_enabled ON "tool"(enabled);
CREATE INDEX IF NOT EXISTS idx_tool_risk ON "tool"(risk_level);
CREATE INDEX IF NOT EXISTS idx_workflow_enabled ON "workflow"(enabled);
CREATE INDEX IF NOT EXISTS idx_hitl_exec_log ON "hitl_approval"(execution_log_id);
CREATE INDEX IF NOT EXISTS idx_hitl_expires ON "hitl_approval"(expires_at);
CREATE INDEX IF NOT EXISTS idx_audit_user_time ON "audit_log"(user_id, created_at);
CREATE INDEX IF NOT EXISTS idx_audit_resource ON "audit_log"(resource, resource_id);
CREATE INDEX IF NOT EXISTS idx_audit_created ON "audit_log"(created_at);
