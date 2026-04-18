## 端口
端口默认 3000，如被占用会自动递增 (3001, 3002...)

## 项目概述
智能办公助手 Agent 平台，基于 MCP 协议，支持多 Agent 协作。

## 技术栈
- Next.js 14 (App Router)
- tRPC (类型安全 API)
- Prisma (ORM)
- PostgreSQL + Redis
- Kafka (消息队列)
- MiniMax-M2.7 (LLM)

## 核心模块
- `/api/chat/stream` - SSE 流式聊天
- `/api/auth/*` - 认证 (NextAuth)
- `src/server/agents/` - Agent 业务逻辑
- `src/server/router/` - tRPC 路由
- `src/server/security/` - HITL、PII 脱敏

## Agent 架构
| Agent | Intent | 功能 |
|-------|--------|------|
| RouterAgent | - | 意图识别，分发到对应 Agent |
| CalendarAgent | calendar | 日程管理 |
| DataQueryAgent | data_query | 销售数据查询 |
| DocumentAgent | document | 文档生成 |
| TaskAgent | task | 任务创建、查询 |
| EmailAgent | email | 邮件发送 |

## 数据库模型
- `task` - 任务表 (title, description, assignee, due_date, priority, status)
- `email_log` - 邮件记录表 (to_address, subject, body, status)
- `sales_data` - 销售数据表 (region, product, sales_amount, order_count)

## 启动服务
```bash
npm run dev       # 开发服务器 (默认 port 3000)
npm run build     # 生产构建
npm test          # 运行测试
```

## 环境变量
```env
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/mszb_agent
```

## 测试命令
```bash
# 测试数据查询
curl -X POST http://localhost:3000/api/chat/stream \
  -H "Content-Type: application/json" \
  -d '{"sessionId":"test-1","content":"东北地区销售额"}'

# 测试任务创建
curl -X POST http://localhost:3000/api/chat/stream \
  -H "Content-Type: application/json" \
  -d '{"sessionId":"test-2","content":"创建一个任务：完成报告，分配给张三"}'

# 测试邮件发送
curl -X POST http://localhost:3000/api/chat/stream \
  -H "Content-Type: application/json" \
  -d '{"sessionId":"test-3","content":"发邮件给张三，主题是测试"}'
```

## Skills
- /代码审查 - 审查代码质量问题
- /智能调试 - 分析错误并修复
- /API测试 - 测试接口功能
- /文档生成 - 生成项目文档