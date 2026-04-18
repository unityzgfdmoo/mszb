# 智能办公助手 Agent 平台 - API 接口文档

**版本**: v1.0
**日期**: 2026-04-17
**Base URL**: `http://localhost:3001/api/trpc`

---

## 目录

1. [概述](#1-概述)
2. [Chat 模块](#2-chat-模块)
3. [Agent 模块](#3-agent-模块)
4. [Tool 模块](#4-tool-模块)
5. [HITL 模块](#5-hitl-模块)
6. [错误码](#6-错误码)
7. [数据类型](#7-数据类型)

---

## 1. 概述

### 认证方式

所有需要认证的接口（`protectedProcedure`）需要在请求头中携带 NextAuth Session Token。

```
Authorization: Bearer <session_token>
```

### 通用响应格式

```json
{
  "code": 0,
  "message": "success",
  "data": { ... },
  "timestamp": 1713254400000
}
```

### 错误响应格式

```json
{
  "code": 40001,
  "message": "Invalid parameter",
  "data": { ... },
  "timestamp": 1713254400000
}
```

---

## 2. Chat 模块

**Router**: `chat`

### 2.1 发送消息

发送用户消息并获取 Agent 响应。

**Endpoint**: `chat.send`

**Request**:
```json
{
  "sessionId": "sess_abc123",
  "content": "帮我查一下华东区Q1销售额",
  "options": {
    "stream": false,
    "metadata": {}
  }
}
```

| 字段 | 类型 | 必填 | 说明 |
|------|------|------|------|
| sessionId | string | ✅ | 会话 ID |
| content | string | ✅ | 消息内容 (1-10000字符) |
| options.stream | boolean | ❌ | 是否流式响应 (默认 false) |
| options.metadata | object | ❌ | 额外元数据 |

**Response**:
```json
{
  "code": 0,
  "message": "success",
  "data": {
    "taskId": "task_xyz789",
    "conversationId": "conv_abc123",
    "intent": "data_query",
    "agentType": "data_query",
    "message": "华东区地区数据显示：总销售额 1.25亿，总订单 8500 笔"
  },
  "requestId": "req_xyz",
  "timestamp": 1713254400000
}
```

---

### 2.2 获取会话历史

获取指定会话的消息历史。

**Endpoint**: `chat.getHistory`

**Request**:
```json
{
  "sessionId": "sess_abc123",
  "limit": 50,
  "before": "msg_xyz"
}
```

| 字段 | 类型 | 必填 | 说明 |
|------|------|------|------|
| sessionId | string | ✅ | 会话 ID |
| limit | number | ❌ | 返回条数 (1-100, 默认 50) |
| before | string | ❌ | 翻页基准消息 ID |

**Response**:
```json
{
  "code": 0,
  "message": "success",
  "data": {
    "messages": [
      {
        "id": "msg_001",
        "role": "user",
        "content": "帮我查一下华东区Q1销售额",
        "metadata": {},
        "createdAt": "2026-04-17T10:00:00Z"
      },
      {
        "id": "msg_002",
        "role": "assistant",
        "content": "华东区地区数据显示...",
        "metadata": {
          "taskId": "task_xyz",
          "intent": "data_query",
          "agentType": "data_query"
        },
        "createdAt": "2026-04-17T10:00:01Z"
      }
    ],
    "hasMore": false
  },
  "timestamp": 1713254400000
}
```

---

### 2.3 获取用户会话列表

获取当前用户的所有会话列表。

**Endpoint**: `chat.listConversations`

**Request**:
```json
{
  "limit": 20
}
```

| 字段 | 类型 | 必填 | 说明 |
|------|------|------|------|
| limit | number | ❌ | 返回条数 (1-50, 默认 20) |

**Response**:
```json
{
  "code": 0,
  "message": "success",
  "data": {
    "conversations": [
      {
        "id": "conv_abc123",
        "sessionId": "sess_abc123",
        "platform": "wecom",
        "status": "active",
        "lastMessage": "帮我查一下销售额",
        "updatedAt": "2026-04-17T10:00:00Z"
      }
    ]
  },
  "timestamp": 1713254400000
}
```

---

### 2.4 关闭会话

关闭指定会话。

**Endpoint**: `chat.closeSession`

**Request**:
```json
{
  "sessionId": "sess_abc123"
}
```

| 字段 | 类型 | 必填 | 说明 |
|------|------|------|------|
| sessionId | string | ✅ | 会话 ID |

**Response**:
```json
{
  "code": 0,
  "message": "success",
  "timestamp": 1713254400000
}
```

---

## 3. Agent 模块

**Router**: `agent`

### 3.1 执行 Agent 任务

直接调用指定类型的 Agent 执行任务。

**Endpoint**: `agent.execute`

**Request**:
```json
{
  "conversationId": "conv_abc123",
  "agentType": "calendar | data_query | document | task | email",
  "userInput": "明天下午3点开会",
  "parameters": {}
}
```

| 字段 | 类型 | 必填 | 说明 |
|------|------|------|------|
| conversationId | string | ✅ | 会话 ID |
| agentType | enum | ✅ | Agent 类型 |
| userInput | string | ✅ | 用户输入 |
| parameters | object | ❌ | 额外参数 |

**Agent 类型枚举**:
- `calendar` - 日程管理
- `data_query` - 数据查询
- `document` - 文档生成
- `task` - 任务管理
- `email` - 邮件处理

**Response (直接执行)**:
```json
{
  "code": 0,
  "message": "success",
  "data": {
    "taskId": "task_xyz789",
    "executionLogId": "log_abc123",
    "status": "completed",
    "result": {
      "message": "已为您安排\"会议\"，时间是4月18日 15点"
    }
  },
  "timestamp": 1713254400000
}
```

**Response (需 HITL 审批)**:
```json
{
  "code": 0,
  "message": "pending_approval",
  "data": {
    "taskId": "task_xyz789",
    "executionLogId": "log_abc123",
    "hitlStatus": "pending",
    "riskLevel": "L3"
  },
  "timestamp": 1713254400000
}
```

---

### 3.2 执行代码 (Sandbox)

在沙盒隔离环境中执行代码。

**Endpoint**: `agent.executeCode`

**Request**:
```json
{
  "code": "print('Hello World')",
  "language": "python | javascript | typescript",
  "timeout": 30000
}
```

| 字段 | 类型 | 必填 | 说明 |
|------|------|------|------|
| code | string | ✅ | 要执行的代码 |
| language | enum | ✅ | 语言类型 |
| timeout | number | ❌ | 超时时间 (毫秒, 默认 30000) |

**Response**:
```json
{
  "code": 0,
  "message": "success",
  "data": {
    "success": true,
    "output": "Hello World\n",
    "exitCode": 0,
    "duration": 152
  },
  "timestamp": 1713254400000
}
```

---

### 3.3 获取执行日志

获取 Agent 任务的执行日志。

**Endpoint**: `agent.getExecutionLog`

**Request**:
```json
{
  "taskId": "task_xyz789"
}
```

| 字段 | 类型 | 必填 | 说明 |
|------|------|------|------|
| taskId | string | ✅ | 任务 ID |

**Response**:
```json
{
  "code": 0,
  "message": "success",
  "data": {
    "id": "log_abc123",
    "taskId": "task_xyz789",
    "agentType": "calendar",
    "userPrompt": "明天下午3点开会",
    "agentThought": null,
    "toolCalls": [],
    "toolResults": null,
    "riskLevel": "L1",
    "hitlStatus": null,
    "status": "completed",
    "errorMsg": null,
    "createdAt": "2026-04-17T10:00:00Z",
    "completedAt": "2026-04-17T10:00:01Z"
  },
  "timestamp": 1713254400000
}
```

---

## 4. Tool 模块

**Router**: `tool`

### 4.1 注册工具

注册一个新的 MCP 工具。

**Endpoint**: `tool.register`

**Request**:
```json
{
  "name": "query_sales",
  "description": "查询销售数据",
  "endpoint": "https://api.example.com/sales",
  "method": "POST",
  "riskLevel": "L1 | L2 | L3 | L4",
  "authType": "token_pass | user_delegate",
  "parameters": [
    {
      "name": "region",
      "type": "string",
      "required": true,
      "description": "地区"
    }
  ],
  "headers": {
    "X-API-Key": "xxx"
  }
}
```

| 字段 | 类型 | 必填 | 说明 |
|------|------|------|------|
| name | string | ✅ | 工具名称 (1-100字符) |
| description | string | ❌ | 工具描述 |
| endpoint | string | ✅ | 工具端点 URL |
| method | enum | ✅ | HTTP 方法 |
| riskLevel | enum | ❌ | 风险等级 (默认 L1) |
| authType | enum | ❌ | 鉴权类型 (默认 token_pass) |
| parameters | array | ❌ | 参数定义 |
| headers | object | ❌ | 额外请求头 |

**风险等级说明**:
- `L1` - 低风险 (查询类) - 直接执行
- `L2` - 中风险 (任务创建) - 日志记录
- `L3` - 高风险 (邮件发送) - 需要 HITL 审批
- `L4` - 极高风险 (系统配置) - 多级审批

**Response**:
```json
{
  "code": 0,
  "message": "success",
  "data": {
    "toolId": "tool_xyz789"
  },
  "timestamp": 1713254400000
}
```

---

### 4.2 获取工具列表

获取已注册的工具列表。

**Endpoint**: `tool.list`

**Request**:
```json
{
  "enabled": true,
  "riskLevel": "L1",
  "limit": 50
}
```

| 字段 | 类型 | 必填 | 说明 |
|------|------|------|------|
| enabled | boolean | ❌ | 按启用状态筛选 |
| riskLevel | enum | ❌ | 按风险等级筛选 |
| limit | number | ❌ | 返回条数 (1-100, 默认 50) |

**Response**:
```json
{
  "code": 0,
  "message": "success",
  "data": {
    "tools": [
      {
        "id": "tool_xyz789",
        "name": "query_sales",
        "description": "查询销售数据",
        "endpoint": "https://api.example.com/sales",
        "method": "POST",
        "riskLevel": "L1",
        "authType": "token_pass",
        "enabled": true,
        "createdAt": "2026-04-17T10:00:00Z"
      }
    ]
  },
  "timestamp": 1713254400000
}
```

---

### 4.3 获取工具详情

获取指定工具的详细信息。

**Endpoint**: `tool.get`

**Request**:
```json
{
  "id": "tool_xyz789"
}
```

| 字段 | 类型 | 必填 | 说明 |
|------|------|------|------|
| id | string | ✅ | 工具 ID |

**Response**:
```json
{
  "code": 0,
  "message": "success",
  "data": {
    "id": "tool_xyz789",
    "name": "query_sales",
    "description": "查询销售数据",
    "endpoint": "https://api.example.com/sales",
    "method": "POST",
    "riskLevel": "L1",
    "authType": "token_pass",
    "parameters": [
      {
        "name": "region",
        "type": "string",
        "required": true,
        "description": "地区"
      }
    ],
    "headers": {
      "X-API-Key": "xxx"
    },
    "enabled": true,
    "createdAt": "2026-04-17T10:00:00Z",
    "updatedAt": "2026-04-17T10:00:00Z"
  },
  "timestamp": 1713254400000
}
```

---

### 4.4 更新工具

更新工具信息。

**Endpoint**: `tool.update`

**Request**:
```json
{
  "id": "tool_xyz789",
  "name": "query_sales_v2",
  "riskLevel": "L2",
  "enabled": false
}
```

| 字段 | 类型 | 必填 | 说明 |
|------|------|------|------|
| id | string | ✅ | 工具 ID |
| name | string | ❌ | 工具名称 |
| description | string | ❌ | 工具描述 |
| endpoint | string | ❌ | 工具端点 URL |
| method | enum | ❌ | HTTP 方法 |
| riskLevel | enum | ❌ | 风险等级 |
| authType | enum | ❌ | 鉴权类型 |
| parameters | array | ❌ | 参数定义 |
| headers | object | ❌ | 额外请求头 |
| enabled | boolean | ❌ | 是否启用 |

**Response**:
```json
{
  "code": 0,
  "message": "success",
  "data": {
    "toolId": "tool_xyz789"
  },
  "timestamp": 1713254400000
}
```

---

### 4.5 删除工具

删除指定工具。

**Endpoint**: `tool.delete`

**Request**:
```json
{
  "id": "tool_xyz789"
}
```

| 字段 | 类型 | 必填 | 说明 |
|------|------|------|------|
| id | string | ✅ | 工具 ID |

**Response**:
```json
{
  "code": 0,
  "message": "success",
  "timestamp": 1713254400000
}
```

---

### 4.6 执行工具

执行指定工具。

**Endpoint**: `tool.execute`

**Request**:
```json
{
  "toolId": "tool_xyz789",
  "parameters": {
    "region": "华东"
  }
}
```

| 字段 | 类型 | 必填 | 说明 |
|------|------|------|------|
| toolId | string | ✅ | 工具 ID |
| parameters | object | ❌ | 执行参数 |

**Response (L1/L2 工具)**:
```json
{
  "code": 0,
  "message": "success",
  "data": {
    "toolName": "query_sales",
    "result": {
      "message": "Tool execution placeholder"
    }
  },
  "timestamp": 1713254400000
}
```

**Response (L3/L4 工具 - 需 HITL)**:
```json
{
  "code": 50001,
  "message": "Tool query_sales requires HITL approval",
  "timestamp": 1713254400000
}
```

---

## 5. HITL 模块

**Router**: `hitl`

### 5.1 获取待审批列表

获取当前待审批的 HITL 请求列表。

**Endpoint**: `hitl.listPending`

**Request**:
```json
{
  "limit": 20
}
```

| 字段 | 类型 | 必填 | 说明 |
|------|------|------|------|
| limit | number | ❌ | 返回条数 (1-50, 默认 20) |

**Response**:
```json
{
  "code": 0,
  "message": "success",
  "data": {
    "approvals": [
      {
        "id": "approval_xyz",
        "executionLogId": "log_abc123",
        "riskLevel": "L3",
        "createdAt": "2026-04-17T10:00:00Z",
        "expiresAt": "2026-04-17T10:30:00Z"
      }
    ]
  },
  "timestamp": 1713254400000
}
```

---

### 5.2 审批操作

审批或拒绝一个 HITL 请求。

**Endpoint**: `hitl.approve`

**Request**:
```json
{
  "approvalId": "approval_xyz",
  "approved": true,
  "comment": "确认执行"
}
```

| 字段 | 类型 | 必填 | 说明 |
|------|------|------|------|
| approvalId | string | ✅ | 审批 ID |
| approved | boolean | ✅ | 是否批准 |
| comment | string | ❌ | 审批意见 |

**Response**:
```json
{
  "code": 0,
  "message": "success",
  "data": {
    "approved": true
  },
  "timestamp": 1713254400000
}
```

---

### 5.3 检查审批状态

检查指定执行日志的 HITL 审批状态。

**Endpoint**: `hitl.checkStatus`

**Request**:
```json
{
  "executionLogId": "log_abc123"
}
```

| 字段 | 类型 | 必填 | 说明 |
|------|------|------|------|
| executionLogId | string | ✅ | 执行日志 ID |

**Response**:
```json
{
  "code": 0,
  "message": "success",
  "data": {
    "status": "pending | approved | rejected"
  },
  "timestamp": 1713254400000
}
```

---

## 6. 错误码

### 通用错误 (1xxxx)

| 错误码 | 说明 |
|--------|------|
| 40001 | 错误的请求 |
| 40002 | 未认证 |
| 40003 | 无权限 |
| 40004 | 资源不存在 |
| 50001 | 服务器内部错误 |
| 50002 | 服务不可用 |

### 业务错误 (2xxxx)

| 错误码 | 说明 |
|--------|------|
| 20001 | 会话不存在 |
| 20002 | 会话已过期 |
| 20003 | Agent 执行失败 |
| 20004 | 工具不存在 |
| 20005 | 工具执行失败 |
| 20006 | 工作流不存在 |
| 20007 | HITL 待审批 |
| 20008 | HITL 已拒绝 |

### 验证错误 (3xxxx)

| 错误码 | 说明 |
|--------|------|
| 30001 | 参数无效 |
| 30002 | 缺少参数 |
| 30003 | 参数过长 |

---

## 7. 数据类型

### Platform (平台类型)
```typescript
type Platform = 'wecom' | 'feishu' | 'dingtalk';
```

### RiskLevel (风险等级)
```typescript
type RiskLevel = 'L1' | 'L2' | 'L3' | 'L4';
```

### HitlStatus (HITL 状态)
```typescript
type HitlStatus = 'pending' | 'approved' | 'rejected';
```

### ExecutionStatus (执行状态)
```typescript
type ExecutionStatus = 'running' | 'completed' | 'failed';
```

### AgentType (Agent 类型)
```typescript
type AgentType = 'router' | 'calendar' | 'data_query' | 'document' | 'task' | 'email';
```

### ToolParameter (工具参数定义)
```typescript
interface ToolParameter {
  name: string;
  type: 'string' | 'number' | 'boolean' | 'object' | 'array';
  required?: boolean;
  description?: string;
  default?: unknown;
  enum?: string[];
}
```

---

## 附录：tRPC 调用示例

### 浏览器端调用
```typescript
import { createTRPCProxyClient, httpBatchLink } from '@trpc/client';
import type { AppRouter } from '@/server/router';

const client = createTRPCProxyClient<AppRouter>({
  links: [
    httpBatchLink({
      url: '/api/trpc',
    }),
  ],
});

// 发送消息
const result = await client.chat.send.mutate({
  sessionId: 'sess_abc123',
  content: '帮我查一下华东区Q1销售额',
});
```

### cURL 调用
```bash
# 由于 tRPC 需要特殊格式，建议使用 REST API 或 tRPC 客户端
curl -X POST http://localhost:3001/api/trpc/chat.send \
  -H "Content-Type: application/json" \
  -d '{"0":{"sessionId":"sess_abc123","content":"test"}}'
```
